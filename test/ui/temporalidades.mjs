// Temporalidades: mes y año en la barra, una escrita a mano (armada sumando velas), guardarla y
// quitarla, y que las armadas cuadren con las velas de la fuente. node test/ui/temporalidades.mjs
import { launch, ok, done, J, MOUSE } from './cdp.mjs';

const b = await launch(undefined, { port: 9450, args: MOUSE });
const bar = () => b.eval(`[...document.querySelectorAll('#ivs button')].map((e) => (e.classList.contains('on') ? '*' : '') + (e.classList.contains('tmp') ? '~' : '') + e.textContent).join(' ')`);
const st = () => b.eval(`({ iv: velas.cfg.interval, n: velas.data.ms.length, shown: velas.series.candle.data().length, status: document.getElementById('status').textContent, title: document.querySelector('.legend b').textContent })`);
const pick = async (iv, wait = 2500) => { await b.click(`#ivs [data-iv="${iv}"]`); await b.sleep(wait); };
// Velas de la fuente, sumadas aquí por fecha UTC con la clave que se le dé: deben dar lo mismo que la app.
const check = (src, key) => b.eval(`(async () => {
  const j = await (await fetch(${J(src)})).json(), rows = Array.isArray(j) ? j : j.rows, D = velas.data, m = new Map();
  for (const r of rows) { const k = (${key})(new Date(r[0])); const c = m.get(k); if (!c) m.set(k, [+r[2], +r[3], +r[4]]); else { c[0] = Math.max(c[0], +r[2]); c[1] = Math.min(c[1], +r[3]); c[2] = +r[4]; } }
  const n = D.ms.length - 1, k = (${key})(new Date(D.ms[n - 1])), c = m.get(k);
  return { k, mine: [D.h[n - 1], D.l[n - 1], D.c[n - 1]], src: c, same: !!c && c[0] === D.h[n - 1] && c[1] === D.l[n - 1] && c[2] === D.c[n - 1] };
})()`);
try {
  await b.sleep(4500);
  ok('la barra trae mes y año, en orden', (await bar()) === '1m 5m 15m 1h *4h 1D 1S 1M 1A', await bar());

  await pick('1M');
  let s = await st();
  ok('1M: velas de mes de Binance', s.iv === '1M' && s.n > 50 && s.shown === s.n && s.title.endsWith('· 1M'), J(s));
  ok('1M: cada vela abre el día 1', await b.eval(`velas.data.ms.slice(-24).every((t) => new Date(t).getUTCDate() === 1 && new Date(t).getUTCHours() === 0)`));
  ok('1M: el futuro sigue de mes en mes', await b.eval(`[0, 1, 2].map((k) => new Date(velas.future(k)).getUTCDate()).every((d) => d === 1)`));

  await pick('1y', 3000);
  s = await st();
  ok('1A: armada con meses', s.iv === '1y' && s.n >= 6 && s.title.endsWith('· 1A'), J(s));
  ok('1A: el penúltimo año cuadra con los meses', (await check('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1M&limit=1000', `(d) => d.getUTCFullYear()`)).same);

  // escribir una a mano
  await b.click('#ivAdd'); await b.sleep(200);
  ok('"+" abre el campo con el cursor puesto', await b.eval(`!document.getElementById('ivBox').hidden && document.activeElement.id === 'ivIn'`));
  await b.type('45'); await b.key('Enter', 'Enter', 13); await b.sleep(3000);
  s = await st();
  ok('45 = 45 minutos, armada con 15m', s.iv === '45m' && s.n > 200 && s.shown === s.n, J(s));
  ok('45m sale punteada entre 15m y 1h', (await bar()).includes('15m *~45m 1h'), await bar());
  ok('45m: la penúltima cuadra con las de 15m', (await check('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=1000', `(d) => Math.floor(d / 27e5)`)).same);
  ok('45m: el stream escucha las de 15m', await b.eval(`document.getElementById('status').textContent`) === 'en vivo');
  ok('ofrece guardarla', await b.eval(`document.getElementById('ivSave').textContent`) === 'Guardar 45m en la barra');
  await b.click('#ivSave'); await b.sleep(200);
  ok('guardada: queda fija y el cuadro se cierra', (await bar()).includes('15m *45m 1h') && await b.eval(`document.getElementById('ivBox').hidden && velas.cfg.ivs.join() === '45m'`), await bar());

  // otras formas de escribir
  for (const [txt, iv] of [['2D', '2d'], ['120', '2h'], ['6M', '6M'], ['3 meses', '3M'], ['2s', '2w']]) {
    await b.click('#ivAdd'); await b.sleep(150);
    await b.type(txt); await b.key('Enter', 'Enter', 13); await b.sleep(2500);
    s = await st();
    ok(`"${txt}" abre ${iv}`, s.iv === iv && s.n > 3 && s.shown === s.n, J(s));
    await b.key('Escape', 'Escape', 27); await b.sleep(100);
  }
  ok('2S: semanas desde el lunes', await b.eval(`velas.data.ms.slice(-10).every((t) => new Date(t).getUTCDay() === 1)`));
  await b.click('#ivAdd'); await b.sleep(150);
  await b.type('7x'); await b.key('Enter', 'Enter', 13); await b.sleep(300);
  ok('algo que no es temporalidad avisa y no cambia', (await st()).iv === '2w' && await b.eval(`!document.getElementById('toast').hidden`));
  await b.key('Escape', 'Escape', 27);

  // la bolsa: meses y años armados con días
  await b.eval(`velas.tabs.open('$AAPL')`); await b.sleep(3500);
  await pick('1M', 3500);
  s = await st();
  ok('$AAPL 1M: armada con días', s.iv === '1M' && s.n > 30, J(s));
  ok('$AAPL 1M: el penúltimo mes cuadra con los días', (await check('https://velas.andino.trade/api/klines?symbol=AAPL&interval=1d&limit=1000', `(d) => d.getUTCFullYear() * 12 + d.getUTCMonth()`)).same);
  await pick('1y', 6000);
  s = await st();
  ok('$AAPL 1A: trae años hacia atrás', s.iv === '1y' && s.n >= 5, J(s));

  // persiste al recargar; quitarla desde el cuadro
  await b.send('Page.reload', {}); await b.sleep(5000);
  ok('al recargar sigue guardada', (await bar()).includes('15m 45m 1h'), await bar());
  await b.click('#ivAdd'); await b.sleep(150);
  await b.click('#ivSaved .del'); await b.sleep(150);
  ok('la × la quita de la barra', !(await bar()).includes('45m') && await b.eval(`velas.cfg.ivs.length === 0`), await bar());
  ok('sin errores en la consola', !b.errors().length, b.errors().join('\n'));
} finally {
  await b.close();
  done();
}
