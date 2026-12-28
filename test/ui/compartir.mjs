// Compartir (enlace e imagen), la copia de lo guardado y borrarlo todo. Con Binance de mentira
// (falso.mjs), en localhost:8768. El portapapeles y el menú del sistema van simulados.
// node test/ui/compartir.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, ok, done, J, MOUSE } from './cdp.mjs';
import { falso, guardado, precio } from './falso.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORT = 8768 + +(process.env.VELAS_PUERTO || 0);
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const url = `http://localhost:${PORT}/index.html`;
const T0 = Math.floor(Date.now() / 1000) - 12 * 86400, P0 = Math.round(precio('BTCUSDT', T0 * 1000));
const CFG = {
  v: 2, side: true, tabs: [{ s: 'BTCUSDT', iv: '4h' }, { s: '$AAPL', iv: '1d' }], tab: 1, osc: 'rsi', look: 'cvd', lists: [{ name: 'Mía', open: true, items: ['ETHUSDT', '$KO'] }],
  draws: { BTCUSDT: [{ k: 'line', t1: T0, p1: P0, t2: T0 + 6 * 86400, p2: P0, color: '#ff00ff', w: 6, ext: false }, { k: 'long', t1: T0, p1: P0, t2: T0 + 5 * 86400, p2: P0 * 1.2, sl: P0 * 0.8, acct: 54321, risk: 1 }] },
};
// Lo que recogería el sistema: textos copiados, imágenes, archivos descargados o compartidos.
const RECOGE = `;(() => { const R = window.recoge = { texto: [], img: [], archivos: [], share: [], falla: false };
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { R.texto.push(t); }, write: async (xs) => { if (R.falla) throw new DOMException('no', 'NotAllowedError'); R.img.push(await xs[0].getType('image/png')); } } });
  const c = URL.createObjectURL; URL.createObjectURL = (b) => { R.archivos.push(b); return c.call(URL, b); };
  HTMLAnchorElement.prototype.click = function () { R.nombre = this.download; };
  Object.defineProperty(navigator, 'share', { value: async (d) => { R.share.push(d); } }); Object.defineProperty(navigator, 'canShare', { value: () => true });
  const f = CanvasRenderingContext2D.prototype.fillText; R.letras = []; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { if (R.mira) R.letras.push(t); return f.call(this, t, ...a); }; })()`;
const ready = async (b) => { for (let i = 0; i < 80 && await b.eval(`typeof velas === 'object' && velas.data.ms.length > 500`) !== true; i++) await b.sleep(100); await b.sleep(150); };
const open = async (port, { hash = '', cfg = null, pre = '', red = {}, ...extra } = {}) => { const b = await launch(url + hash, { port, args: MOUSE, preload: falso(red) + ';' + (cfg ? guardado(cfg) : '') + RECOGE + pre, ...extra }); await ready(b); return b; };
const st = (b) => b.eval(`({ tabs: velas.cfg.tabs.map((t) => t.s + ' ' + t.iv).join(), tab: velas.cfg.tab, s: velas.cfg.symbol, iv: velas.cfg.interval, hash: location.hash, n: velas.data.ms.length, aviso: toast.hidden ? '' : toast.firstChild.textContent })`);

async function enlaces() {
  let b = await open(9640, { hash: '#s=ETHUSDT&iv=1h' });
  try {
    let s = await st(b);
    ok('primera visita con un enlace: abre esa gráfica, y solo esa', s.tabs === 'ETHUSDT 1h' && s.iv === '1h' && s.n === 1000 && !s.hash, J(s));
    await b.send('Page.reload'); await ready(b); s = await st(b);
    ok('   recargar no la repite', s.tabs === 'ETHUSDT 1h', J(s));
  } finally { await b.close(); }
  b = await open(9641, { hash: '#s=ETHUSDT&iv=1h', cfg: CFG, red: { noHay: ['NOHAYUSDT'] } });
  try {
    let s = await st(b);
    ok('quien ya la usaba conserva sus pestañas: el enlace abre otra', s.tabs === 'BTCUSDT 4h,$AAPL 1d,ETHUSDT 1h' && s.tab === 2 && s.n === 1000, J(s));
    const go = async (h) => { await b.eval(`location.hash = ${J(h)}`); await b.sleep(500); return st(b); };
    s = await go('#s=%24AAPL&iv=1d');
    ok('   con la app abierta, uno de una gráfica que ya tiene va a su pestaña', s.tab === 1 && s.tabs.split(',').length === 3 && !s.hash, J(s));
    s = await go('#s=SOLUSDT&iv=2h');
    ok('   y uno nuevo abre otra', s.tab === 3 && s.s === 'SOLUSDT' && s.iv === '2h' && s.n === 1000, J(s));
    s = await go('#s=NOHAYUSDT&iv=1h');
    ok('   un símbolo que no existe avisa y vuelve a donde estaba', s.tab === 3 && s.tabs.split(',').length === 4 && s.aviso.includes('NOHAYUSDT') && s.n === 1000, J(s));
    const antes = (await st(b)).tabs;
    for (const h of ['#s=<img src=x>&iv=1h', '#s=&iv=1h', '#otra', '#s=ETHUSDT%00&iv=1h']) await go(h);
    ok('   lo que no es un enlace de estos no hace nada', (await st(b)).tabs === antes && !b.errors().length, J([await st(b), b.errors()]));
    s = await go('#s=ETHUSDT&iv=99999x');
    ok('   una temporalidad imposible usa la que se está viendo', s.s === 'ETHUSDT' && s.iv === '2h', J(s));
  } finally { await b.close(); }
  // Con la red lenta se toca otra temporalidad antes de que cargue lo del enlace: manda lo tocado, en su pestaña.
  for (const cfg of [null, CFG]) {
    b = await launch(url + '#s=ETHUSDT&iv=1h', { port: cfg ? 9648 : 9647, args: MOUSE, preload: falso({ lento: 1200 }) + ';' + (cfg ? guardado(cfg) : '') });
    try {
      await b.sleep(900); await b.eval(`document.querySelector('#ivs [data-iv="1d"]').click()`); await ready(b); await b.sleep(300);
      const s = await st(b);
      ok(`red lenta y otra temporalidad antes de cargar (${cfg ? 'ya la usaba' : 'primera visita'}): el enlace no se pierde`, s.s === 'ETHUSDT' && s.iv === '1d' && s.tabs === (cfg ? 'BTCUSDT 4h,$AAPL 1d,ETHUSDT 1d' : 'ETHUSDT 1d'), J(s));
    } finally { await b.close(); }
  }
  b = await open(9642, { cfg: { ...CFG, tab: 0 }, pre: `;if (window === top && !sessionStorage.getItem('y')) { sessionStorage.setItem('y', '1'); sessionStorage.setItem('velas.enlace', '#s=LTCUSDT&iv=1h'); }` });
  try { const s = await st(b); ok('el enlace sobrevive a la mudanza de la app de tienda', s.s === 'LTCUSDT' && s.tabs.split(',').length === 3, J(s)); } finally { await b.close(); }
}

async function imagen() {
  const b = await open(9643, { cfg: { ...CFG, tab: 0 } });
  try {
    await b.click('#shareBtn');
    ok('computador: copiar enlace, copiar imagen, guardar imagen', await b.eval(`[...shareBox.children].map((e) => e.textContent).join()`) === 'Copiar enlace,Copiar imagen,Guardar imagen');
    await b.click('#shareBox [data-do="link"]');
    ok('   el enlace lleva a la gráfica que se ve', J(await b.eval(`recoge.texto`)) === J(['https://velas.micapi.com/app/#s=BTCUSDT&iv=4h']) && (await st(b)).aviso === 'Enlace copiado.', J([await b.eval(`recoge.texto`), await st(b)]));
    await b.eval(`velas.tabs.show(1)`); await b.sleep(500); await b.click('#shareBtn'); await b.click('#shareBox [data-do="link"]');
    ok('   también el de la bolsa', await b.eval(`recoge.texto[1]`) === 'https://velas.micapi.com/app/#s=%24AAPL&iv=1d', await b.eval(`recoge.texto[1]`));
    await b.eval(`velas.tabs.show(0)`); await b.sleep(500);
    const p = await b.eval(`(() => { const g = velas.draw.geom(velas.draw.list[0]), r = velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect(), o = document.getElementById('chart').getBoundingClientRect(); return { x: r.left + g.x2 - 8, y: r.top + g.y1, ix: r.left - o.left + g.x2 - 8, iy: r.top - o.top + g.y1, w: o.width, h: o.height }; })()`);
    await b.click(p); const sel = await b.eval(`!!velas.draw.sel`);
    // Lo pintado: solo mientras se saca la imagen, que la pantalla sigue pintando lo suyo.
    await b.eval(`(() => { const c = velas.chart, o = c.takeScreenshot; c.takeScreenshot = (...a) => { recoge.mira = true; const r = o.apply(c, a); recoge.foto = recoge.letras; recoge.letras = []; setTimeout(() => { recoge.mira = false; }, 0); return r; }; })()`); await b.click('#shareBtn'); await b.click('#shareBox [data-do="image"]'); await b.sleep(500);
    const r = await b.eval(`(async () => { const im = await createImageBitmap(recoge.img[0]), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const k = im.width / ${p.w}, q = [...x.getImageData(Math.round(${p.ix} * k), Math.round(${p.iy} * k), 1, 1).data]; const u = c.toDataURL(); return { w: im.width / ${p.w}, h: im.height / k, q, letras: recoge.letras, foto: recoge.foto, sel: !!velas.draw.sel, aviso: toast.textContent }; })()`);
    ok('la imagen: tamaño de la gráfica más el pie, con los dibujos', r.w >= 1 && Math.abs(r.h - p.h - 28) < 2 && r.q[0] > 230 && r.q[1] < 40 && r.q[2] > 200, J({ ...r, letras: 0, foto: 0 }));
    const T = r.letras.join(' '), F = r.foto.join(' ');
    ok('   con la leyenda y la dirección', ['BTCUSDT', 'EMA', 'RSI', 'Vol', 'velas.micapi.com'].every((x) => T.includes(x)), T.slice(0, 600));
    ok('   la posición, sin cantidad ni montos', /R\/R/.test(F) && !/Cant\.|543\.21|54,321/.test(F) && !/%\s·/.test(F) && !/\d\d:\d\d/.test(F), F);
    ok('   y lo elegido sigue elegido, con sus montos en pantalla', sel && r.sel && await b.eval(`velas.draw.geom(velas.draw.list[1]).boxes[2].lines[1].startsWith('Cant.')`));
    await b.click('#shareBtn'); await b.click('#shareBox [data-do="save"]'); await b.sleep(400);
    ok('guardar: un PNG con nombre', /^velas-BTCUSDT-4h-\d{4}-\d\d-\d\d\.png$/.test(await b.eval(`recoge.nombre`)) && await b.eval(`recoge.archivos[0].type`) === 'image/png', await b.eval(`recoge.nombre`));
    await b.eval(`recoge.falla = true`); await b.click('#shareBtn'); await b.click('#shareBox [data-do="image"]'); await b.sleep(400);
    ok('si no deja copiar, la imagen se muestra', await b.eval(`!pic.hidden && pic.querySelector('img').naturalWidth > 500`)); await b.shot('co-imagen');
    await b.key('Escape', 'Escape', 27);
    ok('   y Esc la cierra', await b.eval(`pic.hidden`) && !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function telefono() {
  const b = await open(9644, { cfg: { ...CFG, tab: 0, side: false }, phone: { w: 360, h: 800, dpr: 2 }, args: [], lang: 'en-US' });
  try {
    await b.tap('#shareBtn');
    const m = await b.eval(`({ t: [...shareBox.children].map((e) => e.textContent).join(), min: Math.min(...[...shareBox.children].map((e) => e.getBoundingClientRect().height)), r: shareBox.getBoundingClientRect().right, b: shareBtn.getBoundingClientRect().right, armed: !!(history.state && history.state.velas) })`);
    ok('teléfono: compartir enlace o imagen, dentro de la pantalla y del tamaño del dedo', m.t === 'Share link,Share image,Save image' && m.min >= 40 && m.r <= 360 && m.b <= 360 && m.armed, J(m)); await b.shot('co-menu');
    await b.eval(`history.back()`); await b.sleep(300);
    ok('   «atrás» cierra el menú', await b.eval(`shareBox.hidden`));
    await b.tap('#shareBtn'); await b.tap('#shareBox [data-do="link"]'); await b.tap('#shareBtn'); await b.tap('#shareBox [data-do="image"]'); await b.sleep(600);
    const s = await b.eval(`recoge.share.map((d) => d.url || d.files[0].name + ' ' + d.files[0].type + ' ' + (d.files[0].size > 20000))`);
    ok('   salen por el menú del sistema', s.length === 2 && s[0].endsWith('#s=BTCUSDT&iv=4h') && /\.png image\/png true$/.test(s[1]), J(s));
    await b.eval(`(async () => { const u = URL.createObjectURL(recoge.share[1].files[0]); const i = document.body.appendChild(new Image()); i.src = u; i.style.cssText = 'position:fixed;inset:0;width:360px;z-index:99'; })()`); await b.sleep(400); await b.shot('co-tel-imagen');
    ok('   sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function copia() {
  let b = await open(9645, { cfg: CFG }), texto, antes;
  try {
    await b.click('#cfgBtn'); await b.eval(`copySave.click()`); await b.sleep(300);
    texto = await b.eval(`recoge.archivos[0].text()`); antes = await b.eval(`JSON.stringify(velas.cfg)`);
    ok('guardar copia: un archivo de texto con todo', /^velas-copia-\d{4}-\d\d-\d\d\.txt$/.test(await b.eval(`recoge.nombre`)) && J(JSON.parse(texto).cfg) === antes, texto.slice(0, 200));
  } finally { await b.close(); }
  b = await open(9646, { cfg: { v: 2, side: false, tabs: [{ s: 'SOLUSDT', iv: '1h' }], tab: 0, lists: [{ name: 'Otra', open: true, items: ['SOLUSDT'] }] } });
  const cfg = () => b.eval(`JSON.stringify({ ...velas.cfg, side: true })`);
  const traer = async (t) => { await b.eval(`copyText.value = ${J(t)}; copyUse.click()`); await b.sleep(400); await ready(b); return st(b); };
  try {
    const mio = await cfg();
    await b.click('#cfgBtn'); await b.eval(`copyOpen.click()`);
    for (const t of ['', 'hola', '[1,2]', '{"a":1}', '{"velas":1}', texto.slice(0, 300)]) { const s = await traer(t); if (s.aviso !== 'Eso no es una copia de Velas.' || await cfg() !== mio) { ok('un texto cualquiera se rechaza', false, J([t.slice(0, 40), s])); break; } }
    ok('un texto que no es una copia no cambia nada', await cfg() === mio);
    let s = await traer(texto);
    ok('traer copia en otro aparato: todo igual', await cfg() === antes && s.aviso === 'Copia traída.' && s.n === 1000, J([s, (await cfg()).slice(0, 300)]));
    ok('   menos si la lista está a la vista, que es de cada aparato', await b.eval(`velas.cfg.side`) === false);
    await b.click('#toast button'); await b.sleep(500); await ready(b);
    ok('   y se puede deshacer', await cfg() === mio && await b.eval(`copyBack.hidden`), (await cfg()).slice(0, 300));
    await traer(texto); await b.sleep(7300); const back = await b.eval(`toast.hidden && !copyBack.hidden`); await b.eval(`copyBack.click()`); await b.sleep(500); await ready(b);
    ok('   también cuando el aviso ya se fue, desde Tus datos', back && await cfg() === mio, J([back, (await cfg()).slice(0, 200)]));
    const mala = JSON.parse(texto); Object.assign(mala.cfg, { ma: [{ on: true, type: 'EMA', len: 1e9, color: '"><img src=x onerror=alert(1)>' }], osc: 'x', lists: [{ name: '<img src=x onerror="window.mal=1">', open: true, items: ['ETHUSDT', '<b>', 7] }], tabs: [{ s: '../x', iv: '1h' }], names: { ETHUSDT: '<img src=x onerror="window.mal=1">' } });
    s = await traer(J(mala));
    ok('una copia con basura entra limpia', J(await b.eval(`[velas.cfg.ma[0].len, velas.cfg.ma[0].color, velas.cfg.osc, velas.cfg.lists[0].items.join(), !!window.mal, document.querySelectorAll('#side img').length]`)) === J([10, '#f5c542', 'sqz', 'ETHUSDT', false, 0]), J(s));

    // ---- borrar ----
    await b.eval(`for (const k of ['velas.uso', 'velas.yo', 'velas.mudanza']) localStorage.setItem(k, 'x'); localStorage.setItem('velas.cat.v1', '{}'); wipeBtn.click()`); await b.sleep(200);
    ok('borrar todo pide un segundo toque', await b.eval(`wipeBtn.textContent`) === '¿Borrar todo? Toca otra vez' && await b.eval(`velas.cfg.lists[0].items.length`) === 1);
    await b.eval(`wipeBtn.click()`); await b.sleep(500); await ready(b);
    const f = await b.eval(`({ tabs: velas.cfg.tabs.map((t) => t.s).join(), lists: velas.cfg.lists.length, draws: Object.keys(velas.cfg.draws).length, llaves: Object.keys(localStorage).filter((k) => k.startsWith('velas.') && k !== 'velas.cat.v1').sort().join() })`);
    ok('   queda como recién instalada, sin tocar la marca de la mudanza ni las del conteo', J(f) === J({ tabs: 'BTCUSDT', lists: 4, draws: 0, llaves: 'velas.cfg.v1,velas.mudanza,velas.uso,velas.yo' }), J(f));
    ok('   sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

const r = await Promise.allSettled([enlaces(), imagen(), telefono(), copia()]);
server.kill();
for (const x of r) if (x.status === 'rejected') ok('la prueba terminó', false, x.reason.stack);
done();
