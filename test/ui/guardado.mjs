// Lo guardado: dos ventanas a la vez, deshacer y rehacer, memoria llena y guardado ilegible. Con
// Binance de mentira (falso.mjs). Sirve esta carpeta en localhost:8767, porque dos páginas abiertas
// desde archivos no comparten lo guardado.  node test/ui/guardado.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, ok, done, J, MOUSE } from './cdp.mjs';
import { falso, guardado, precio } from './falso.mjs';

const ROOT = process.env.VELAS_RAIZ || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORT = 8767 + +(process.env.VELAS_PUERTO || 0);
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const url = `http://localhost:${PORT}/index.html`;
const T0 = Math.floor(Date.now() / 1000) - 12 * 86400, P0 = Math.round(precio('BTCUSDT', T0 * 1000));
const L = (p, t = T0) => ({ k: 'line', t1: t, p1: p, t2: t + 6 * 86400, p2: p + 500, color: '#4aa3ff', w: 2, ext: false });
const CFG = { v: 2, tabs: [{ s: 'BTCUSDT', iv: '4h' }], tab: 0, lists: [{ name: 'Cripto', open: true, items: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'] }, { name: 'Otra', open: true, items: ['$AAPL'] }], draws: { BTCUSDT: [L(P0)] } };
const open = async (port, preload = '', extra = {}) => { const b = await launch(url, { port, args: MOUSE, preload: falso() + ';' + preload, ...extra }); for (let i = 0; i < 60 && await b.eval(`typeof velas === 'object' && velas.data.ms.length > 500`) !== true; i++) await b.sleep(100); return b; };
const Z = (b, mod = 2) => b.key('z', 'KeyZ', 90, mod); // 2 = Ctrl, 10 = Ctrl + Mayús

async function ventanas() { // la otra ventana es un marco con la misma app y el mismo almacenamiento
  const b = await open(9610, guardado(CFG));
  try {
    await b.eval(`new Promise((r) => { const f = document.createElement('iframe'); f.src = location.href; f.style.cssText = 'position:fixed;left:0;top:0;width:900px;height:600px;z-index:99'; f.onload = r; document.body.append(f); window.F = f; })`);
    await b.eval(`(async () => { for (let i = 0; i < 60 && !(F.contentWindow.velas && F.contentWindow.velas.data.ms.length > 500); i++) await new Promise((r) => setTimeout(r, 100)); })()`);
    const poner = (w, p) => `(() => { const W = ${w}, d = W.document, c = W.velas.chart.panes()[0].getHTMLElement().cells[1], r = c.getBoundingClientRect(), y = r.top + W.velas.series.candle.priceToCoordinate(${p});
      d.querySelector('[data-tool="hline"]').click(); for (const t of ['pointerdown', 'pointerup']) c.querySelector('canvas').dispatchEvent(new W.PointerEvent(t, { bubbles: true, isPrimary: true, button: 0, pointerType: 'mouse', ctrlKey: true, clientX: r.left + 300, clientY: y })); })()`;
    const mid = await b.eval(`velas.data.c[velas.data.c.length - 30]`);
    await b.eval(poner('window', mid)); await b.sleep(200);
    const both = () => b.eval(`(async () => { await new Promise((r) => setTimeout(r, 300)); const n = (w) => (w.velas.cfg.draws.BTCUSDT || []).length; return [n(window), n(F.contentWindow), JSON.parse(localStorage.getItem('velas.cfg.v1')).draws.BTCUSDT.length]; })()`);
    let r = await both();
    ok('un dibujo hecho en una ventana aparece en la otra', J(r) === '[2,2,2]', J(r));
    await b.eval(`F.contentWindow.document.querySelector('#ivs [data-iv="1h"]').click()`); await b.sleep(500);
    r = await both();
    ok('   y cambiar la temporalidad en la otra no lo borra', J(r) === '[2,2,2]' && await b.eval(`velas.cfg.interval`) === '4h', J(r));
    // A la vez: esta quita un símbolo de la lista y la otra pone un dibujo, sin alcanzar a enterarse.
    await b.eval(`document.querySelector('#lists .it[data-s="SOLUSDT"] [data-act="rm"]').click(); ${poner('F.contentWindow', mid * 1.01)}`);
    r = await both();
    const l = await b.eval(`[velas, F.contentWindow.velas].map((v) => v.cfg.lists[0].items.join())`);
    ok('   dos cambios seguidos, uno en cada una: quedan los dos', J(r) === '[3,3,3]' && l.every((x) => x === 'BTCUSDT,ETHUSDT'), J([r, l]));
    await b.eval(`velas.undo()`); r = await both();
    ok('   deshacer aquí devuelve lo de aquí, no lo de la otra', J(r) === '[3,3,3]' && (await b.eval(`velas.cfg.lists[0].items.length`)) === 3, J(r));
    ok('   sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function deshacer() {
  const b = await open(9611, guardado(CFG));
  const draws = () => b.eval(`JSON.stringify(velas.cfg.draws)`), items = () => b.eval(`velas.cfg.lists.map((l) => l.name + ':' + l.items.join()).join('|')`);
  const aviso = () => b.eval(`toast.hidden ? '' : toast.firstChild.textContent + '|' + (toast.querySelector('button') || { textContent: '' }).textContent`);
  try {
    const d0 = await draws(), l0 = await items();
    const p = await b.eval(`(() => { const g = velas.draw.geom(velas.draw.list[0]), r = velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect(); return { x: r.left + (g.x1 + g.x2) / 2, y: r.top + (g.y1 + g.y2) / 2 }; })()`);
    await b.click(p); await b.key('Delete', 'Delete', 46);
    ok('Supr borra el dibujo y ofrece deshacer', await draws() === '{}' && await aviso() === 'Dibujo borrado.|Deshacer', await aviso());
    await b.click('#toast button');
    ok('   el botón lo devuelve igual', await draws() === d0 && await aviso() === '', await draws());
    await b.click(p); await b.key('Delete', 'Delete', 46); await Z(b);
    ok('   Ctrl+Z también', await draws() === d0);
    await Z(b, 10);
    ok('   Ctrl+Mayús+Z lo vuelve a borrar, y Ctrl+Z lo devuelve', await draws() === '{}' && (await Z(b), await draws()) === d0);
    await b.sleep(750);
    await b.mouse('mouseMoved', p.x, p.y); await b.mouse('mousePressed', p.x, p.y, { button: 'left', buttons: 1, clickCount: 1 }); for (let k = 1; k <= 5; k++) await b.mouse('mouseMoved', p.x + 8 * k, p.y + 6 * k, { button: 'left', buttons: 1 }); await b.mouse('mouseReleased', p.x + 40, p.y + 30, { button: 'left', clickCount: 1 }); await b.sleep(100);
    ok('mover un dibujo también se deshace', await draws() !== d0 && (await Z(b), await draws()) === d0, await draws());
    await b.eval(`document.querySelector('#lists .it[data-s="ETHUSDT"] [data-act="rm"]').click()`);
    ok('quitar de la lista ofrece deshacer', await items() !== l0 && await aviso() === 'ETH salió de la lista.|Deshacer', await aviso());
    await b.click('#toast button');
    ok('   y vuelve a su lugar', await items() === l0, await items());
    await b.eval(`(() => { const x = document.querySelectorAll('#lists .sec')[1].querySelector('[data-act="del"]'); x.click(); x.click(); })()`);
    ok('borrar una sección también', await items() !== l0 && (await Z(b), await items()) === l0, await items());
    await b.click('#tabAdd'); await b.sleep(400); await b.eval(`document.querySelector('#ivs [data-iv="1h"]').click()`); await b.sleep(400);
    await b.eval(`velas.chart.timeScale().setVisibleLogicalRange({ from: 700, to: 800 })`); await b.sleep(150);
    await b.click('#tabList .tab.on button'); await b.sleep(200);
    ok('cerrar una pestaña ofrece deshacer', await b.eval(`velas.cfg.tabs.length`) === 1 && await aviso() === 'Pestaña de BTC cerrada.|Deshacer', await aviso());
    await b.click('#toast button'); await b.sleep(300);
    const t = await b.eval(`({ n: velas.cfg.tabs.length, tab: velas.cfg.tab, iv: velas.cfg.interval, from: Math.round(velas.chart.timeScale().getVisibleLogicalRange().from) })`);
    ok('   y vuelve con su encuadre', J(t) === J({ n: 2, tab: 1, iv: '1h', from: 700 }), J(t));
    await b.eval(`(() => { const c = document.querySelector('[data-k="volume"]'); c.checked = false; c.dispatchEvent(new Event('input', { bubbles: true })); const m = document.querySelector('[data-k="ma.0.len"]'); m.value = 33; m.dispatchEvent(new Event('input', { bubbles: true })); })()`); await b.sleep(400);
    await b.eval(`resetBtn.click()`);
    const f = await b.eval(`[velas.cfg.ma[0].len, velas.cfg.volume]`); await b.click('#toast button');
    ok('Restablecer se puede deshacer', J(f) === '[10,true]' && J(await b.eval(`[velas.cfg.ma[0].len, velas.cfg.volume]`)) === '[33,false]', J([f, await b.eval(`[velas.cfg.ma[0].len, velas.cfg.volume]`)]));
    await b.click('#sym'); await b.type('abc'); await Z(b); // en un campo es el deshacer del navegador
    ok('Ctrl+Z dentro del buscador no toca nada de la gráfica', await b.eval(`velas.cfg.ma[0].len`) === 33);
    await b.key('Escape', 'Escape', 27);
    for (let i = 0; i < 12; i++) await Z(b);
    ok('cuando no queda nada, lo dice', await aviso() === 'No hay nada que deshacer.|' && await draws() === d0 && await items() === l0, await aviso());
    ok('sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function fallas() {
  let b = await open(9612, guardado(CFG) + `;(() => { const s = Storage.prototype.setItem; window.__lleno = false; Storage.prototype.setItem = function (k, v) { if (window.__lleno) throw new DOMException('lleno', 'QuotaExceededError'); s.call(this, k, v); }; })()`);
  try {
    await b.eval(`window.__lleno = true; document.querySelector('#ivs [data-iv="1h"]').click()`); await b.sleep(400);
    ok('memoria llena: abrir otra temporalidad no molesta con avisos', await b.eval(`toast.hidden`));
    await b.eval(`logBtn.click()`);
    const m = await b.eval(`toast.hidden ? '' : toast.textContent`);
    await b.eval(`toast.hidden = true; logBtn.click()`);
    ok('   al cambiar algo lo dice, una sola vez', /^No se pudo guardar/.test(m) && await b.eval(`toast.hidden`), m);
  } finally { await b.close(); }
  const roto = (copia) => `if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('velas.cfg.v1', '{"v":2,"tabs":[{"s":"ETH'); ${copia ? `localStorage.setItem('velas.cfg.ayer', ${J(J({ day: 'ayer', cfg: CFG }))});` : ''} }`;
  for (const copia of [true, false]) {
    b = await open(copia ? 9613 : 9614, roto(copia));
    try {
      const r = await b.eval(`({ n: (velas.cfg.draws.BTCUSDT || []).length, roto: localStorage.getItem('velas.cfg.roto'), aviso: toast.hidden ? '' : toast.textContent, ok: !!JSON.parse(localStorage.getItem('velas.cfg.v1')) })`);
      ok(copia ? 'guardado ilegible: se aparta y se abre la última copia' : '   sin copia, abre como nueva y lo dice', r.n === (copia ? 1 : 0) && r.roto.startsWith('{"v":2') && /no se pudo leer/.test(r.aviso) && r.ok, J(r));
    } finally { await b.close(); }
  }
  // Valores absurdos (editados a mano o de una copia dañada): cada uno cae a lo de fábrica.
  b = await open(9615, guardado({ ...CFG, ma: [{ on: true, type: 'XXX', len: 1e9, color: 'rojo' }], sqz: { bbLen: -4, kcMult: 900 }, adx: { mode: 'x', len: 0 }, fib: { ret: [{ on: true, v: 1e6, color: 'url(x)' }] }, drawDef: { line: { color: '<b>', w: 99 } } }));
  try {
    const c = await b.eval(`({ ma: velas.cfg.ma[0], bb: velas.cfg.sqz.bbLen, kc: velas.cfg.sqz.kcMult, adx: [velas.cfg.adx.mode, velas.cfg.adx.len], fib: velas.cfg.fib.ret[0], line: velas.cfg.drawDef.line, n: velas.data.ms.length })`);
    ok('valores fuera de rango caen a los de fábrica', J(c) === J({ ma: { on: true, type: 'EMA', len: 10, color: '#f5c542' }, bb: 20, kc: 1.5, adx: ['wilder', 14], fib: { on: true, v: 0, color: '#787b86' }, line: { color: '#4aa3ff', w: 2, ext: false }, n: 1000 }) && !b.errors().length, J([c, b.errors()]));
  } finally { await b.close(); }
}

const r = await Promise.allSettled([ventanas(), deshacer(), fallas()]); // cada una cierra su navegador
server.kill();
for (const x of r) if (x.status === 'rejected') ok('la prueba terminó', false, x.reason.stack);
done();
