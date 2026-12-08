// Buscador: la lista de lo que coincide mientras se escribe un símbolo, con mouse y teclado y con el
// dedo. node test/ui/buscador.mjs
// El buscador de la bolsa (api/search) va simulado, con 250 ms de demora, y el catálogo de Binance
// se fija tras comprobar que el de verdad se baja: así la lista es la misma en cada corrida. Con
// VELAS_URL (el sitio publicado) no se simula nada y solo corre lo que no depende de qué conteste.
import { launch, ok, done, J, MOUSE } from './cdp.mjs';

const REAL = !!process.env.VELAS_URL;
const CAT = { spot: 'BTCUSDT,ETHUSDT,SOLUSDT,XRPUSDT,DOGEUSDT,SUIUSDT,SHIBUSDT,PENGUUSDT,EURUSDT,ETHBTC,SOLEUR,BTCEUR', perp: 'BTCUSDT.P,ETHUSDT.P,SOLUSDT.P,XAUUSDT.P,RKLBUSDT.P' };
const BOLSA = [
  ['RKLB', 'Rocket Lab Corporation', 'NASDAQ', 'EQUITY'], ['RKLX', 'Defiance Daily Target 2X Long RKLB ETF', 'NASDAQ', 'ETF'],
  ['F', 'Ford Motor Company', 'NYSE', 'EQUITY'], ['KO', 'The Coca-Cola Company', 'NYSE', 'EQUITY'], ['GOLD', 'Gold Feb 27', 'COMEX', 'FUTURE'],
  ['PENGU-USD', 'Pudgy Penguins USD', 'CCC', 'CRYPTOCURRENCY'], ['NOPE-USD', 'No está en Binance USD', 'CCC', 'CRYPTOCURRENCY'],
  ['ETH=F', 'Ethereum Dec 26', 'CME', 'FUTURE'], ['A/B', 'símbolo imposible', 'X', 'EQUITY'], ['7203.T', 'トヨタ自動車', 'Tokyo', 'EQUITY'], ['RTRY', 'Reintenta Corp', 'NYSE', 'EQUITY'],
];
// Antes que la app: api/search contesta lo de BOLSA que empiece por lo escrito o lo lleve en el nombre.
const FAKE = `(() => {
  const real = window.fetch, BOLSA = ${J(BOLSA)};
  window.buscadas = [];
  window.fetch = (u, o) => {
    const m = /\\/search\\?q=([^&]*)/.exec(String(u));
    if (!m) return real(u, o);
    const q = decodeURIComponent(m[1]);
    window.buscadas.push(q);
    if (q === 'reintenta' && window.buscadas.filter((x) => x === q).length === 1) return Promise.resolve(new Response('{"code":502}', { status: 502 })); // el servidor, ocupado la primera vez
    const rows = BOLSA.filter((r) => r[0].toLowerCase().startsWith(q) || r[1].toLowerCase().includes(q));
    return new Promise((go) => setTimeout(() => go(new Response(JSON.stringify({ rows }))), 250));
  };
})()`;
const fixCat = `localStorage.setItem('velas.cat.v1', JSON.stringify({ at: Date.now(), spot: ${J(CAT.spot)}, perp: ${J(CAT.perp)} }))`;

const tools = (b) => ({
  ids: () => b.eval(`document.getElementById('sug').hidden ? [] : [...document.querySelectorAll('.sg')].map((e) => e.dataset.s)`),
  on: () => b.eval(`(document.querySelector('.sg.on') || { dataset: {} }).dataset.s || null`),
  row: (id) => b.eval(`(() => { const e = document.querySelector('.sg[data-s="${id}"]'); return e && { tk: e.querySelector('.tk').textContent, hl: e.querySelector('.tk b').textContent, nm: e.querySelector('.nm').textContent, tg: e.querySelector('.tg').textContent, fav: !!e.querySelector('.st') }; })()`),
  st: () => b.eval(`({ s: velas.cfg.symbol, tabs: velas.cfg.tabs.length, sym: document.getElementById('sym').value, focus: document.activeElement.id, toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent, n: velas.data.ms.length })`),
  async until(fn, ms = 6000) { for (let t = 0; t < ms; t += 100) { const v = await fn(); if (v) return v; await b.sleep(100); } return false; },
  opened(id, ms) { return this.until(() => b.eval(`velas.cfg.symbol === ${J(id)} && velas.data.ms.length > 10 && document.getElementById('status').textContent !== 'cargando'`), ms); },
  async reset() { await b.key('Escape', 'Escape', 27); await b.eval(`document.getElementById('toast').hidden = true; velas.tabs.open('BTCUSDT'); while (velas.cfg.tabs.length > 1) velas.tabs.close(0)`); await this.opened('BTCUSDT'); },
});

// ---------- Escritorio: mouse y teclado ----------
let b = await launch(undefined, { port: 9470, args: MOUSE, preload: REAL ? '' : FAKE });
let t = tools(b);
try {
  await b.sleep(4500);
  ok('al abrir no hay lista', (await t.ids()).length === 0 && await b.eval(`document.getElementById('sug').hidden`));
  await b.click('#sym');
  ok('con mouse, el clic en el campo selecciona lo que hay (escribir lo reemplaza)', await b.eval(`(() => { const i = document.getElementById('sym'); return i.value === 'BTCUSDT' && i.selectionStart === 0 && i.selectionEnd === 7; })()`));
  await b.key('Escape', 'Escape', 27);

  // El catálogo de Binance de verdad: se baja solo y queda guardado en el aparato.
  const cat = await t.until(() => b.eval(`(() => { const c = JSON.parse(localStorage.getItem('velas.cat.v1') || 'null'); return c && { spot: c.spot.split(','), perp: c.perp.split(','), age: Date.now() - c.at }; })()`), 12000);
  ok('el catálogo de Binance se baja y se guarda', cat && cat.spot.length > 300 && cat.spot.slice(0, 40).includes('BTCUSDT') && cat.age < 60000, J(cat && { spot: cat.spot.length, perp: cat.perp.length }));
  ok('catálogo: los pares en USDT van primero y por volumen', cat && cat.spot.slice(0, 100).every((x) => x.endsWith('USDT')) && cat.spot.indexOf('BTCUSDT') < 5, J(cat && cat.spot.slice(0, 6)));
  ok('catálogo: solo símbolos que la app sabe pedir (sin vencimientos ni raros)', cat && [...cat.spot, ...cat.perp].every((x) => /^[A-Z0-9]{2,30}(\.P)?$/.test(x)));
  ok('catálogo: trae los perpetuos', cat && cat.perp.length > 100 && cat.perp.includes('BTCUSDT.P'), J(cat && cat.perp.slice(0, 4)));

  await b.type('bt'); await b.sleep(200);
  ok('con el catálogo de verdad, "bt" trae BTC', (await t.ids()).includes('BTCUSDT'), J(await t.ids()));
  const dt = await b.eval(`(() => { const i = document.getElementById('sym'), t0 = performance.now(); for (const v of ['s', 'so', 'sol', 'b', 'e', 'a']) { i.value = v; i.dispatchEvent(new Event('input')); } return (performance.now() - t0) / 6; })()`);
  ok('pintar la lista toma menos de 8 ms por letra', dt < 8, `${dt.toFixed(2)} ms`);
  await b.key('Escape', 'Escape', 27);

  if (!REAL) {
    // De aquí en adelante, un catálogo fijo.
    await b.eval(fixCat); await b.send('Page.reload', {}); await b.sleep(4500);

    await b.type('s'); await b.sleep(120);
    let ids = await t.ids();
    ok('una letra en cualquier parte abre la lista al instante', ids.length > 3 && await b.eval(`document.activeElement.id === 'sym'`), J(ids));
    ok('"s": primero lo de la lista propia', ['SOLUSDT', '$SPY', '$SPX', '$SHOP'].every((x) => ids.slice(0, 4).includes(x)) && (await t.row('SOLUSDT')).fav && !(await t.row('SUIUSDT')).fav, J(ids));
    ok('"s": después, cripto y bolsa alternadas', ids.slice(4).join() === 'SUIUSDT,$SMH,SHIBUSDT,$SILVER', J(ids.slice(4)));
    const bx = await b.box('#sug'), fl = await b.box('#sym');
    ok('la lista sale pegada bajo el campo', Math.abs(bx.l - fl.l) < 2 && bx.t - fl.b >= 2 && bx.t - fl.b < 8 && bx.w === 360, J({ bx, fl }));
    await b.type('ol'); await b.sleep(120);
    ids = await t.ids();
    ok('"sol": el igual a lo escrito va arriba y marcado, con su perpetuo', ids[0] === 'SOLUSDT' && ids[1] === 'SOLUSDT.P' && await t.on() === 'SOLUSDT', J(ids));
    let r = await t.row('SOLUSDT');
    ok('renglón: símbolo corto, lo escrito resaltado, nombre y clase', r.tk === 'SOL' && r.hl === 'SOL' && r.nm === 'Solana' && r.tg === 'Cripto' && (await t.row('SOLUSDT.P')).tg === 'Perpetuo' && (await t.row('SOLEUR')).tk === 'SOLEUR', J(r));
    await b.key('Enter', 'Enter', 13);
    ok('Enter abre el marcado', await t.opened('SOLUSDT'), J(await t.st()));
    ok('…y la lista se cierra y el campo suelta el cursor', (await t.ids()).length === 0 && (await t.st()).focus !== 'sym');
    await t.reset();

    // Por nombre, sin tildes, con lo que la app ya sabe.
    await b.type('petroleo'); await b.sleep(120);
    ok('por nombre y sin tilde: "petroleo" trae el WTI y el Brent', (await t.ids()).slice(0, 2).join() === '$USOIL,$UKOIL', J(await t.ids()));
    await b.key('Escape', 'Escape', 27);
    await b.type('bitcoin'); await b.sleep(120);
    ok('"bitcoin" trae BTC', (await t.ids())[0] === 'BTCUSDT', J(await t.ids()));
    await b.key('Escape', 'Escape', 27);
    ok('Esc cierra la lista y el campo vuelve al símbolo que se ve', (await t.ids()).length === 0 && (await t.st()).sym === 'BTCUSDT' && (await t.st()).focus !== 'sym', J(await t.st()));

    // La bolsa llega un momento después y se suma.
    await b.type('rklb'); await b.sleep(120);
    ok('"rklb": al instante, lo que ya se sabe', (await t.ids()).join() === 'RKLBUSDT.P', J(await t.ids()));
    await t.until(async () => (await t.ids()).includes('$RKLB'), 2000);
    ids = await t.ids(); r = await t.row('$RKLB');
    ok('…y enseguida lo que la bolsa conoce, con el exacto arriba', ids[0] === '$RKLB' && ids.includes('$RKLX') && ids.includes('RKLBUSDT.P') && await t.on() === '$RKLB', J(ids));
    ok('renglón de la bolsa: nombre y dónde cotiza', r && r.tk === 'RKLB' && r.nm === 'Rocket Lab Corporation' && r.tg === 'NASDAQ' && (await t.row('$RKLX')).tg === 'ETF', J(r));
    await b.click('.sg[data-s="$RKLX"]');
    ok('un clic abre ese renglón', await t.opened('$RKLX', 9000), J(await t.st()));
    ok('…y cierra la lista', (await t.ids()).length === 0 && (await t.st()).focus !== 'sym');
    await t.reset();

    // Enter más rápido que la red: abre lo mismo que con la lista ya completa.
    await b.type('rklb'); await b.key('Enter', 'Enter', 13);
    ok('"rklb" + Enter de corrido abre la acción, no el perpetuo que salía primero', await t.opened('$RKLB', 9000), J(await t.st()));
    await t.reset();
    await b.type('coca cola'); await b.key('Enter', 'Enter', 13);
    ok('un nombre + Enter abre lo primero de la lista', await t.opened('$KO', 9000), J(await t.st()));
    ok('…sin avisar que no encontró nada', (await t.st()).toast === '', (await t.st()).toast);
    await t.reset();
    await b.type('zzqqx'); await b.key('Enter', 'Enter', 13);
    ok('lo que no existe avisa y no cambia nada', await t.until(async () => (await t.st()).toast.includes('No encontré ZZQQX'), 9000) && (await t.st()).s === 'BTCUSDT', J(await t.st()));
    await t.reset();

    // Entre los iguales a lo escrito, el orden de siempre: cripto, bolsa, perpetuo.
    await b.type('eurusd'); await b.sleep(120);
    ids = await t.ids();
    ok('"eurusd" es primero EURUSDT de Binance y después la divisa, como al tantear', ids[0] === 'EURUSDT' && ids[1] === '$EURUSD', J(ids));
    await b.key('Escape', 'Escape', 27);
    await b.eval(`velas.cfg.lists[1].items.push('$XRP')`);
    await b.type('xrp'); await b.sleep(120);
    ids = await t.ids();
    ok('estar en la lista propia no le quita el primer puesto a la cripto igual a lo escrito', ids[0] === 'XRPUSDT' && ids[1] === '$XRP' && (await t.row('$XRP')).fav, J(ids));
    await b.key('Escape', 'Escape', 27);
    await b.eval(`velas.cfg.lists[1].items.pop()`);

    // Lo que se abre mientras se busca manda sobre la búsqueda.
    await b.type('coca cola'); await b.key('Enter', 'Enter', 13);
    await b.click('.it[data-s="ETHUSDT"]');
    await b.sleep(3500);
    ok('un clic en la lista mientras se busca: queda lo del clic, no lo buscado', (await t.st()).s === 'ETHUSDT' && (await t.st()).toast === '', J(await t.st()));
    await t.reset();

    // Un nombre en otro alfabeto no tiene qué tantear: Enter abre lo que la bolsa encontró.
    await b.click('#sym');
    await b.eval(`(() => { const i = document.getElementById('sym'); i.value = 'トヨタ'; i.dispatchEvent(new Event('input')); })()`);
    await t.until(async () => (await t.ids()).includes('$7203.T'), 2000);
    await b.key('Enter', 'Enter', 13);
    ok('un nombre en otro alfabeto + Enter abre lo que la bolsa encontró', await t.opened('$7203.T', 9000), J(await t.st()));
    await t.reset();
    await b.click('#sym'); await b.key('Backspace', 'Backspace', 8); await b.key('Enter', 'Enter', 13); await b.sleep(600);
    ok('Enter con el campo vacío no hace ni avisa nada', (await t.st()).s === 'BTCUSDT' && (await t.st()).toast === '', J(await t.st()));

    // Flechas.
    await b.type('eth'); await b.sleep(500);
    ids = await t.ids();
    ok('"eth": ETH, su perpetuo y el par ETHBTC', ids[0] === 'ETHUSDT' && ids[1] === 'ETHUSDT.P' && ids.includes('ETHBTC') && ids.includes('$ETH=F'), J(ids));
    await b.key('ArrowDown', 'ArrowDown', 40);
    ok('↓ marca el siguiente y no mueve el cursor del texto', await t.on() === ids[1] && await b.eval(`document.getElementById('sym').selectionStart`) === 3);
    await b.key('ArrowUp', 'ArrowUp', 38); await b.key('ArrowUp', 'ArrowUp', 38);
    ok('↑ desde el primero va al último', await t.on() === ids[ids.length - 1], await t.on());
    await b.key('ArrowDown', 'ArrowDown', 40); await b.key('ArrowDown', 'ArrowDown', 40);
    await b.key('Enter', 'Enter', 13);
    ok('Enter abre el que marcaron las flechas', await t.opened('ETHUSDT.P'), J(await t.st()));
    await t.reset();

    // Forzar la clase, como siempre.
    await b.click('#sym'); await b.type('btc.p'); await b.sleep(120);
    ok('"btc.p": solo perpetuos', (await t.ids()).join() === 'BTCUSDT.P', J(await t.ids()));
    await b.key('Escape', 'Escape', 27);
    await b.click('#sym'); await b.type('$eth'); await b.sleep(600);
    ok('"$eth": solo bolsa', (await t.ids()).join() === '$ETH=F', J(await t.ids()));
    await b.key('Escape', 'Escape', 27);
    await b.type('ethbtc'); await b.sleep(120);
    ok('un par escrito entero va arriba', (await t.ids())[0] === 'ETHBTC', J(await t.ids()));
    await b.key('Escape', 'Escape', 27);

    // Lo que la bolsa nombra y Binance tiene es la cripto de Binance; lo que la app no sabría pedir no sale.
    await b.type('pudgy'); await t.until(async () => (await t.ids()).length, 2000);
    r = await t.row('PENGUUSDT');
    ok('una cripto hallada por su nombre abre el par de Binance', (await t.ids()).join() === 'PENGUUSDT' && r.nm === 'Pudgy Penguins' && r.tg === 'Cripto', J([await t.ids(), r]));
    await b.key('Escape', 'Escape', 27);
    await b.type('gol'); await b.sleep(600);
    ids = await t.ids(); r = await t.row('$GOLD');
    ok('lo que la bolsa repite no sale dos veces, y conserva el nombre de la app', ids.filter((x) => x === '$GOLD').length === 1 && r.nm === 'Oro' && r.tg === 'Materias primas' && r.fav, J([ids, r]));
    await b.key('Escape', 'Escape', 27);
    await b.type('no esta'); await b.sleep(600);
    ok('una cripto que Binance no tiene no se ofrece', (await t.ids()).length === 0, J(await t.ids()));
    await b.key('Escape', 'Escape', 27);
    await b.type('simbolo imp'); await b.sleep(600);
    ok('un símbolo imposible que mande el servidor no se pinta', (await t.ids()).length === 0, J(await t.ids()));
    await b.key('Escape', 'Escape', 27);

    // Si el servidor no contesta a la primera, la app vuelve a preguntar una vez.
    await b.type('reintenta'); await b.sleep(500);
    ok('si la bolsa no contesta, la lista sigue con lo que ya se sabe', (await t.ids()).length === 0 && (await b.eval(`buscadas.filter((x) => x === 'reintenta').length`)) === 1);
    ok('…y un segundo intento la trae', await t.until(async () => (await t.ids()).includes('$RTRY'), 3000) && (await b.eval(`buscadas.filter((x) => x === 'reintenta').length`)) === 2, J(await t.ids()));
    await b.sleep(1500);
    ok('…sin seguir preguntando', (await b.eval(`buscadas.filter((x) => x === 'reintenta').length`)) === 2);
    await b.key('Escape', 'Escape', 27);

    // Pestaña nueva, clic fuera, y la R.
    await b.type('dog'); await b.sleep(120);
    await b.click('.sg[data-s="DOGEUSDT"]', { modifiers: 2 });
    ok('Ctrl + clic lo abre en una pestaña nueva', await t.opened('DOGEUSDT') && (await t.st()).tabs === 2, J(await t.st()));
    await b.type('xr'); await b.sleep(120);
    await b.click('.sg[data-s="XRPUSDT"]', { button: 'middle' });
    ok('el botón del medio también', await t.opened('XRPUSDT') && (await t.st()).tabs === 3, J(await t.st()));
    await t.reset();
    await b.type('do'); await b.sleep(120);
    await b.click({ x: 700, y: 420 });
    ok('un clic fuera cierra la lista sin abrir nada', (await t.ids()).length === 0 && (await t.st()).s === 'BTCUSDT' && (await t.st()).sym === 'BTCUSDT', J(await t.st()));
    await b.key('r', 'KeyR', 82); await b.type('klb'); await b.sleep(120);
    ok('R seguida de letras sigue siendo un símbolo que empieza por R', (await t.ids())[0] === '$RKLB' && (await t.st()).sym.toUpperCase() === 'RKLB', J([await t.ids(), await t.st()])); // la bolsa ya había contestado por "rklb"
    await b.key('Escape', 'Escape', 27);

    // Agregar a una sección de la lista, con las mismas sugerencias.
    await b.eval(`document.querySelector('.sec:nth-child(4) [data-act=add]').click()`); await b.sleep(200);
    await b.type('sui'); await b.sleep(120);
    const ib = await b.box('.inl'), sb = await b.box('#sug');
    ok('el campo de una sección también sugiere, sin salirse de la pantalla', (await t.ids())[0] === 'SUIUSDT' && sb.r <= 1400 - 6 && sb.l >= 6 && sb.t > ib.b, J({ ib, sb }));
    await b.click('.sg[data-s="SUIUSDT"]');
    ok('elegir uno lo abre y lo deja en esa sección', await t.opened('SUIUSDT') && await b.eval(`velas.cfg.lists[3].items.includes('SUIUSDT')`) && (await t.ids()).length === 0, J(await t.st()));
    await b.eval(`document.querySelector('.sec:nth-child(2) [data-act=add]').click()`); await b.sleep(200);
    await b.type('rklb'); await b.key('Enter', 'Enter', 13);
    ok('y con Enter, igual', await t.opened('$RKLB', 9000) && await b.eval(`velas.cfg.lists[1].items.includes('$RKLB')`), J(await t.st()));
    await b.eval(`document.querySelector('.sec:nth-child(2) [data-act=add]').click()`); await b.sleep(200);
    await b.type('xa'); await b.sleep(120);
    await b.key('Escape', 'Escape', 27); await b.sleep(150);
    ok('Esc en el campo de una sección lo quita con su lista', (await t.ids()).length === 0 && await b.eval(`!document.querySelector('.inl')`));
  }
  ok('sin errores de la app (escritorio)', b.errors(/Ping received after close|CORS policy|Failed to load resource/).length === 0, J(b.errors(/Ping received after close|CORS policy|Failed to load resource/)));
} finally { await b.close(); }

// ---------- Teléfono: con el dedo ----------
if (!REAL) {
  b = await launch(undefined, { port: 9471, phone: { w: 360, h: 800, dpr: 3 }, preload: `${FAKE}; ${fixCat}` });
  t = tools(b);
  try {
    await b.sleep(4500);
    await b.tap('#sym'); await b.sleep(250);
    ok('teléfono: tocar el campo no abre la lista todavía', (await t.ids()).length === 0 && (await t.st()).focus === 'sym');
    // Seleccionar lo que hay sacaría las asas y el menú de copiar de Android justo donde va la lista.
    ok('teléfono: el campo queda vacío, con el símbolo que se ve de fondo y sin nada seleccionado', await b.eval(`(() => { const i = document.getElementById('sym'); return i.value === '' && i.placeholder === 'BTCUSDT' && i.type === 'search'; })()`));
    await b.key('Enter', 'Enter', 13); await b.sleep(500);
    ok('teléfono: Enter con el campo vacío no hace ni avisa nada', (await t.st()).s === 'BTCUSDT' && (await t.st()).toast === '', J(await t.st()));
    await b.tap('#sym'); await b.sleep(250);
    await b.type('so'); await b.sleep(120);
    let ids = await t.ids();
    const bx = await b.box('#sug'), row = await b.box('.sg');
    ok('teléfono: la lista va de lado a lado bajo la barra', ids[0] === 'SOLUSDT' && bx.l === 6 && bx.w === 348 && bx.t > (await b.box('#sym')).b, J(bx));
    ok('teléfono: cada renglón es del tamaño del dedo', row.h >= 44, J(row));
    ok('teléfono: nada se sale por la derecha', await b.eval(`[...document.querySelectorAll('.sg > *')].every((e) => e.getBoundingClientRect().right <= innerWidth - 6)`));

    // El teclado se come media pantalla: la lista se queda en lo que se ve y se desliza.
    await b.eval(`(() => { const i = document.getElementById('sym'); i.value = 's'; i.dispatchEvent(new Event('input')); })()`); await b.sleep(600);
    const full = await b.box('#sug');
    await b.eval(`Object.defineProperty(visualViewport, 'height', { get: () => 420, configurable: true }); visualViewport.dispatchEvent(new Event('resize'))`); await b.sleep(150);
    const kb = await b.box('#sug');
    ok('teléfono: con el teclado afuera la lista no queda debajo de él', full.b > 420 && kb.b <= 416 && kb.h >= 88, J({ full, kb }));
    ok('…y lo que no cabe se alcanza deslizando', await b.eval(`(() => { const e = document.getElementById('sug'); return e.scrollHeight > e.clientHeight + 20; })()`));
    await b.swipe({ x: 180, y: kb.b - 20 }, { x: 180, y: kb.t + 20 });
    ok('deslizar la lista no elige nada ni la cierra', (await t.ids()).length > 3 && (await t.st()).s === 'BTCUSDT' && (await t.st()).focus === 'sym' && await b.eval(`document.getElementById('sug').scrollTop > 20`), J(await t.st()));
    await b.eval(`delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize'))`); await b.sleep(150);

    await b.tap('.sg[data-s="SUIUSDT"]');
    ok('teléfono: un toque abre el renglón', await t.opened('SUIUSDT'), J(await t.st()));
    ok('…y guarda el teclado (el campo suelta el cursor) y la lista', (await t.st()).focus !== 'sym' && (await t.ids()).length === 0);

    // Atrás cierra la lista antes que nada.
    await b.tap('#sym'); await b.sleep(250); await b.type('et'); await b.sleep(150);
    ok('teléfono: con la lista abierta hay una entrada propia en el historial', (await t.ids()).length > 0 && await b.eval(`!!(history.state && history.state.velas)`));
    await b.eval(`history.back()`); await b.sleep(700);
    ok('teléfono: atrás cierra la lista y no sale de la app', (await t.ids()).length === 0 && (await t.st()).s === 'SUIUSDT' && (await t.st()).focus !== 'sym' && await b.eval(`!(history.state && history.state.velas)`), J(await t.st()));
    await b.tap('#sym'); await b.sleep(250); await b.type('et'); await b.sleep(150);
    await b.tap({ x: 180, y: 640 }); await b.sleep(500);
    ok('teléfono: un toque fuera la cierra y retira esa entrada', (await t.ids()).length === 0 && await b.eval(`!(history.state && history.state.velas)`));

    // En el cajón de la lista, el campo queda abajo: la lista sale hacia arriba.
    await b.tap('#sideBtn'); await b.sleep(400);
    await b.eval(`document.querySelector('.sec:nth-child(4) [data-act=add]').click()`); await b.sleep(300);
    await b.type('dog'); await b.sleep(150);
    const ib = await b.box('.inl'), sb = await b.box('#sug');
    ok('teléfono: en el cajón, la lista sale encima del campo cuando abajo no cabe', (await t.ids())[0] === 'DOGEUSDT' && sb.b <= ib.t && sb.t >= 0, J({ ib, sb }));
    await b.tap('.sg[data-s="DOGEUSDT"]');
    ok('teléfono: el toque lo abre y lo deja en la sección', await t.opened('DOGEUSDT') && await b.eval(`velas.cfg.lists[3].items.includes('DOGEUSDT')`), J(await t.st()));

    // Apaisado: poca altura.
    await b.metrics(800, 360, 3, true); await b.sleep(500);
    await b.eval(`velas.cfg.side && document.getElementById('sideBtn').click()`); await b.sleep(300);
    await b.tap('#sym'); await b.sleep(250); await b.type('s'); await b.sleep(600);
    const lb = await b.box('#sug');
    ok('teléfono apaisado: la lista cabe en la pantalla y se desliza', lb.b <= 360 - 6 && lb.w === 360 && await b.eval(`(() => { const e = document.getElementById('sug'); return e.scrollHeight > e.clientHeight; })()`), J(lb));
    // Apaisado y con el teclado afuera quedan ~100 px: ni abajo ni arriba del campo cabe (así se vio en el Redmi).
    await b.eval(`Object.defineProperty(visualViewport, 'height', { get: () => 102, configurable: true }); visualViewport.dispatchEvent(new Event('resize'))`); await b.sleep(150);
    const fb = await b.box('#sym'), kb2 = await b.box('#sug'), r1 = await b.box('.sg.on');
    ok('teléfono apaisado con teclado: la lista va al lado del campo, dentro de lo que se ve', kb2.l >= fb.r + 4 && kb2.t >= 0 && kb2.b <= 102 && kb2.r <= 800 - 6, J({ fb, kb2 }));
    ok('…con el primer renglón a la vista y más bajo', r1 && r1.t >= kb2.t && r1.b <= kb2.b && r1.h === 32, J(r1));
    await b.tap('.sg:nth-child(2)');
    ok('…y un toque abre el renglón', await t.until(async () => (await t.st()).focus !== 'sym' && (await t.ids()).length === 0 && (await t.st()).s !== 'DOGEUSDT'), J(await t.st()));
    await b.eval(`delete visualViewport.height`);
    ok('sin errores de la app (teléfono)', b.errors(/Ping received after close|CORS policy|Failed to load resource/).length === 0, J(b.errors(/Ping received after close|CORS policy|Failed to load resource/)));
  } finally { await b.close(); }
}
done();
