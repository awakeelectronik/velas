// Los datos, con Binance y la bolsa de mentira (falso.mjs): la hora de cada vela donde hay horario de
// verano, pedidos que no contestan, el cierre definitivo de una vela, y seguir cuando el stream no abre.
// node test/ui/datos.mjs
import { launch, ok, done, J, MOUSE, URL_ } from './cdp.mjs';
import { falso, guardado } from './falso.mjs';

const until = async (b, expr, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await b.eval(expr) === true) return (Date.now() - t0) / 1000; await b.sleep(150); } return 0; };
const open = (port, cfg, red, extra = {}) => launch(undefined, { port, args: MOUSE, preload: falso(red) + ';' + guardado(cfg) + (extra.js || ''), ...extra });
const uno = (s, iv) => ({ v: 2, tabs: [{ s, iv }], tab: 0 });

async function horario() { // Madrid: el 25 de octubre de 2026 a las 3:00 vuelven a ser las 2:00
  const b = await launch('about:blank', { port: 9600, args: MOUSE });
  try {
    await b.send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Madrid' });
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: falso({ ahora: Date.UTC(2026, 9, 29, 10, 20) }) + ';' + guardado(uno('BTCUSDT', '1h')) });
    await b.send('Page.navigate', { url: URL_ });
    await until(b, `typeof velas === 'object' && velas.data.ms.length > 900`, 8000);
    const look = () => b.eval(`(() => { const D = velas.data, loc = (ms) => ms / 1000 - new Date(ms).getTimezoneOffset() * 60; let bad = 0, asc = true, rep = 0;
      for (let i = 0; i < D.t.length; i++) { if (i && D.t[i] <= D.t[i - 1]) asc = false; const x = D.t[i] - loc(D.ms[i]); if (x) { if (x === 1) rep++; else bad++; } }
      const at = (ms) => new Date(D.t[D.ms.indexOf(ms)] * 1000).toISOString().slice(11, 16);
      return { n: D.t.length, bad, asc, rep, antes: at(${Date.UTC(2026, 9, 20, 12)}), despues: at(${Date.UTC(2026, 9, 28, 12)}) }; })()`);
    let r = await look();
    ok('Madrid: cada vela lleva la hora que marcaba el reloj, antes y después del cambio', r.n >= 1000 && r.antes === '14:00' && r.despues === '13:00' && !r.bad, J(r));
    ok('   la hora que se repite no rompe el orden', r.asc && r.rep === 1, J(r));
    await b.eval(`velas.chart.timeScale().setVisibleLogicalRange({ from: -5, to: 150 })`);
    await until(b, `velas.data.ms.length > 1500`, 5000);
    r = await look();
    ok('   y tampoco al traer más historia', r.n >= 2000 && r.asc && !r.bad, J(r));
    const fut = await b.eval(`(() => { const s = velas.chart.timeScale(), n = velas.data.t.length; s.setVisibleLogicalRange({ from: n - 50, to: n + 30 }); return [velas.future(0), velas.data.ms[n - 1]]; })()`);
    ok('   la vela siguiente es una hora después', fut[0] - fut[1] === 36e5, J(fut));
    ok('   sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function plazos() { // el primer servidor de Binance se traga los pedidos
  const b = await open(9601, uno('BTCUSDT', '4h'), { mudos: ['data-api.binance.vision'] });
  try {
    const t = await until(b, `typeof velas === 'object' && velas.data.ms.length > 900`, 14000);
    ok('un servidor que no contesta: se carga del otro en unos 8 s', t > 0 && t < 11, `${t} s`);
  } finally { await b.close(); }
}

async function redLenta() { // contesta enseguida, pero las velas tardan 9 s en bajar
  const b = await open(9606, uno('BTCUSDT', '4h'), { cuerpo: 9000 });
  try {
    const t = await until(b, `typeof velas === 'object' && velas.data.ms.length > 900`, 16000);
    ok('red muy lenta: carga, con un solo pedido', t > 8 && t < 13 && await b.eval(`red.pedidos.filter((u) => /klines/.test(u)).length`) === 1, `${t} s`);
  } finally { await b.close(); }
}

async function bolsaMuda() { // la bolsa contesta, y luego se queda callada
  const b = await open(9602, uno('$AAPL', '1d'), {});
  try {
    await until(b, `typeof velas === 'object' && velas.data.ms.length > 900`, 8000);
    await b.eval(`red.rest = 'mudo'; red.pedidos.length = 0`);
    const n = await until(b, `red.pedidos.filter((u) => /klines/.test(u)).length >= 2`, 27000);
    ok('bolsa: si una consulta no contesta, se vuelve a preguntar', n > 0, J(await b.eval(`red.pedidos`)));
    const t = await until(b, `document.getElementById('status').textContent !== 'en vivo'`, 20000);
    ok('   y deja de decir «en vivo»', t > 0 || await b.eval(`document.getElementById('status').textContent`) === 'reconectando', await b.eval(`document.getElementById('status').textContent`));
  } finally { await b.close(); }
}

async function cierres() {
  const b = await open(9603, uno('BTCUSDT', '1m'), { ahora: Date.UTC(2026, 11, 28, 15, 30, 40) });
  try {
    await until(b, `typeof velas === 'object' && velas.data.ms.length > 900 && red.socks.some((s) => s.readyState === 1)`, 8000);
    // La vela de las 15:30 cierra sin que el stream lo cuente: lo primero que llega es la de las 15:31.
    const r = await b.eval(`(async () => { const D = velas.data, t = D.ms[D.ms.length - 1], paso = D.c[D.c.length - 1]; const dn = Date.now; Date.now = () => dn() + 25000; red.pedidos.length = 0;
      red.tick(red.vela('BTCUSDT', '1m', t + 6e4, Date.now())); await new Promise((r) => setTimeout(r, 900));
      const i = D.ms.indexOf(t); return { paso, queda: D.c[i], debe: +red.vela('BTCUSDT', '1m', t)[4], max: D.h[i], debeMax: +red.vela('BTCUSDT', '1m', t)[2], n: D.ms.length - i, pedidos: red.pedidos.length }; })()`);
    ok('una vela que cerró mientras se conectaba queda con su cierre definitivo', r.paso !== r.debe && r.queda === r.debe && r.max === r.debeMax && r.n === 2, J(r));
    ok('   con una sola consulta', r.pedidos === 1, J(r));
    const q = await b.eval(`(async () => { const D = velas.data, t = D.ms[D.ms.length - 1]; red.pedidos.length = 0;
      red.tick(red.vela('BTCUSDT', '1m', t), true); red.tick(red.vela('BTCUSDT', '1m', t + 6e4, t + 9e4)); await new Promise((r) => setTimeout(r, 500));
      return { pedidos: red.pedidos.length, n: D.ms[D.ms.length - 1] - t }; })()`);
    ok('   y si el stream sí dio el cierre, no se pregunta nada', q.pedidos === 0 && q.n === 6e4, J(q));
    // La consulta va atrás del stream: no trae la vela que él ya abrió, y esa se queda.
    const at = await b.eval(`(async () => { const D = velas.data, t = D.ms[D.ms.length - 1], n = D.ms.length, f = window.fetch; let atras = 0;
      window.fetch = (u, o) => (/klines/.test(u) ? (atras++, Promise.resolve(new Response(JSON.stringify([red.vela('BTCUSDT', '1m', t)])))) : f(u, o));
      red.tick(red.vela('BTCUSDT', '1m', t + 6e4, t + 9e4)); await new Promise((r) => setTimeout(r, 400)); window.fetch = f;
      return { atras, n: D.ms.length - n, ultima: D.ms[D.ms.length - 1] - t, cierre: D.c[D.c.length - 2] === +red.vela('BTCUSDT', '1m', t)[4] }; })()`);
    ok('   si la consulta va atrás del stream, corrige la anterior y no borra la nueva', at.atras === 1 && at.n === 1 && at.ultima === 6e4 && at.cierre, J(at));
    // Cierre definitivo de una vela, se cae, y la consulta trae la siguiente a medias: esa también se corrige.
    const cae = await b.eval(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), D = velas.data, t = D.ms[D.ms.length - 1], v = (k, m = 6e4) => red.vela('BTCUSDT', '1m', t + k * 6e4, t + k * 6e4 + m), dn = Date.now;
      red.tick(v(0), true); Date.now = () => t + 6e4 + 2e4; red.socks[red.socks.length - 1].readyState = 3; dispatchEvent(new Event('online')); await w(400);
      const paso = D.c[D.c.length - 1]; Date.now = () => t + 2 * 6e4 + 5e3; red.tick(v(2, 5e3)); await w(400); const i = D.ms.indexOf(t + 6e4); Date.now = dn;
      return { paso, queda: D.c[i], debe: +v(1)[4], n: D.ms.length - i }; })()`);
    ok('   una vela traída a medias tras una caída también queda con su cierre', cae.paso !== cae.debe && cae.queda === cae.debe && cae.n === 2, J(cae));
    const h = await b.eval(`(async () => { const D = velas.data, t = D.ms[D.ms.length - 1]; red.rest = 'falla'; red.pedidos.length = 0;
      for (let k = 0; k < 25; k++) { red.tick(red.vela('BTCUSDT', '1m', t + 5 * 6e4, t + 5.5 * 6e4)); await new Promise((r) => setTimeout(r, 100)); }
      return red.pedidos.filter((u) => /klines/.test(u)).length; })()`);
    ok('un hueco sin red: 25 mensajes no son 25 consultas', h <= 2, `${h} pedidos`); // una, a cada uno de los dos servidores
    ok('   sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function pestanas() { // 45m se arma sumando velas de 15m: al volver a la pestaña no se mezclan con las de otra
  const abre = Math.floor(Date.UTC(2026, 11, 28, 15) / 27e5) * 27e5, t3 = abre + 18e5; // va por la tercera de sus tres velas de 15m
  const b = await open(9604, { v: 2, tabs: [{ s: 'BTCUSDT', iv: '45m' }, { s: 'ETHUSDT', iv: '45m' }], tab: 0 }, { ahora: t3 + 3e5 });
  try {
    await until(b, `typeof velas === 'object' && velas.data.ms.length > 300`, 8000);
    await b.eval(`velas.tabs.show(1)`); await until(b, `velas.data.ms.length > 300 && velas.data.c[0] < 10000`, 5000);
    const r = await b.eval(`(async () => { red.rest = 'mudo'; velas.tabs.show(0); await new Promise((r) => setTimeout(r, 150)); const D = velas.data, n = D.ms.length - 1, t = ${t3};
      const sent = red.tick(red.vela('BTCUSDT', '15m', t, t + 6e5)); await new Promise((r) => setTimeout(r, 300)); return { sent, l: D.l[n], h: D.h[n], c: D.c[n] }; })()`);
    ok('al volver a una pestaña de 45m, un mensaje no mezcla el precio de la otra', r.sent && r.l > 40000 && r.h < 80000, J(r));
  } finally { await b.close(); }
}

async function sinStream() {
  const b = await open(9605, uno('BTCUSDT', '1m'), { ws: 'cortado' }, { phone: { w: 412, h: 915, dpr: 2 }, args: [], js: `;(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms === 60000 ? window.__siesta || 300 : ms, ...a); window.__oculta = false; Object.defineProperty(document, 'hidden', { get: () => window.__oculta }); })()` });
  try {
    await until(b, `typeof velas === 'object' && velas.data.ms.length > 900`, 8000);
    const c0 = await b.eval(`velas.data.c[velas.data.c.length - 1]`);
    const t = await until(b, `velas.data.c[velas.data.c.length - 1] !== ${c0} && document.getElementById('status').textContent === 'cada 10 s'`, 20000);
    ok('sin stream, el precio se sigue moviendo por consulta y lo dice', t > 0, `${t} s · ${await b.eval(`document.getElementById('status').textContent`)}`);
    // vuelve el stream; luego la app queda un minuto fuera de la vista
    await b.eval(`red.ws = 'ok'; dispatchEvent(new Event('online'))`); await b.sleep(400);
    ok('cuando el stream vuelve, «en vivo»', await b.eval(`document.getElementById('status').textContent`) === 'en vivo', await b.eval(`document.getElementById('status').textContent`));
    const r = await b.eval(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), abiertos = () => red.socks.filter((s) => s.readyState === 1).length;
      const a = abiertos(); window.__oculta = true; document.dispatchEvent(new Event('visibilitychange')); await w(700); const o = abiertos();
      window.__oculta = false; document.dispatchEvent(new Event('visibilitychange')); await w(400); return [a, o, abiertos()]; })()`);
    ok('teléfono: tras un minuto fuera de la vista suelta el stream, y al volver lo abre', J(r) === '[1,0,1]', J(r));
    const s = await b.eval(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), abiertos = () => red.socks.filter((s) => s.readyState === 1).length;
      window.__oculta = true; document.dispatchEvent(new Event('visibilitychange')); await w(700); dispatchEvent(new Event('online')); await w(400); const o = abiertos();
      window.__oculta = false; document.dispatchEvent(new Event('visibilitychange')); await w(400); return [o, abiertos()]; })()`);
    ok('   y fuera de la vista no lo vuelve a abrir porque cambie la red', J(s) === '[0,1]', J(s));
    // Menos de un minuto fuera, pero el teléfono cortó la red a los segundos: el intento hecho entretanto quedó colgado.
    const h = await b.eval(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); window.__siesta = 60000; window.__oculta = true; document.dispatchEvent(new Event('visibilitychange'));
      red.ws = 'colgado'; const v = red.socks.at(-1); v.readyState = 3; v.onclose({}); await w(2600); const colgado = red.socks.at(-1).readyState;
      red.ws = 'ok'; window.__oculta = false; document.dispatchEvent(new Event('visibilitychange')); await w(400); return [colgado, red.socks.at(-1).readyState, document.getElementById('status').textContent]; })()`);
    ok('   si el teléfono cortó la red mientras tanto, al volver no espera al intento colgado', J(h) === '[0,1,"en vivo"]', J(h));
    const p = await b.eval(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); red.ws = 'colgado'; dispatchEvent(new Event('online')); await w(200); const v = red.socks.at(-1), a = v.readyState; red.ws = 'ok'; await w(5300);
      return [a, v.readyState, red.socks.at(-1).readyState, document.getElementById('status').textContent]; })()`);
    ok('   un intento colgado se cierra a los 5 s y se abre otro', J(p) === '[0,3,1,"en vivo"]', J(p));
    ok('   sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function elegir() { // tras un hueco grande la puesta al día recarga: si entretanto se elige otro par, manda ese
  const b = await open(9607, uno('BTCUSDT', '1m'), {});
  try {
    await until(b, `typeof velas === 'object' && velas.data.ms.length > 900`, 8000);
    const r = await b.eval(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), dn = Date.now; red.lento = 500; Date.now = () => dn() + 3 * 864e5; dispatchEvent(new Event('online')); await w(300);
      red.lento = 1500; document.querySelector('#lists .it[data-s="ETHUSDT"]').click(); await w(3500); return { s: velas.cfg.symbol, n: velas.data.ms.length }; })()`);
    ok('elegir otro par mientras se pone al día: queda el elegido', r.s === 'ETHUSDT' && r.n === 1000, J(r));
  } finally { await b.close(); }
}

const r = await Promise.allSettled([horario(), plazos(), bolsaMuda(), cierres(), pestanas(), sinStream(), redLenta(), elegir()]); // cada una cierra su navegador
for (const x of r) if (x.status === 'rejected') ok('la prueba terminó', false, x.reason.stack);
done();
