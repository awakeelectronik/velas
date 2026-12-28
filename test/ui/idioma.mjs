// Idioma: con el navegador en otro idioma (o ?lang=en) la app sale en inglés, sin restos en
// español; en español queda como siempre; Español / English en Indicadores → Acerca de cambia y
// queda guardado. node test/ui/idioma.mjs
import { launch, ok, done, J, MOUSE, URL_ } from './cdp.mjs';

const withLang = (l) => URL_ + (URL_.includes('?') ? '&' : '?') + 'lang=' + l;
// Todo el texto de la página (o de root): textos, atributos que se leen o se oyen, y las opciones
// del menú Acciones, aunque no estén a la vista.
const texts = (root) => b.eval(`(() => {
  const root = ${root ? `document.querySelector(${J(root)})` : 'document.body'}, out = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const s = n.nodeValue.trim(); if (s && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) out.push(s); }
  for (const e of root.querySelectorAll('[title],[placeholder],[aria-label],[alt],optgroup[label]'))
    for (const a of ['title', 'placeholder', 'aria-label', 'alt', 'label']) { const v = e.getAttribute(a); if (v) out.push(v); }
  return out;
})()`);
// ¿Parece español? Letras propias del español o palabras que en inglés no se usan.
const ES = new Set(('de del la las el los y en con para por sin una un que se es al lo su sus más nueva nuevo lista vela gráfica gráficas '
  + 'dibujo regla sección pestaña pestañas cerrar borrar quitar agregar abrir mostrar ocultar guardar guardadas precio objetivo entrada '
  + 'riesgo cantidad nivel niveles línea texto acciones índices índice divisas divisa materias cripto bolsa temporalidad escala reiniciar '
  + 'cargando conexión mercado cerrado vivo datos gratis código estrella política privacidad instalar restablecer idioma medias media '
  + 'móviles longitud suavizado método retroceso volumen acerca compresión liberado largo corto alcanzado tocado ver símbolo nombre '
  + 'opciones grosor tamaño relleno extender derecha sombreado etiquetas oro plata cobre petróleo dólar reales futuros volatilidad '
  + 'semana año mes día hora minuto aviso versión actualizar perpetuo fondo futuro abierta cant').split(' '));
const NOT_ES = /Español|Mercado Libre/g; // el botón del idioma y un nombre propio
// "Y" (año en inglés, 1Y) y "Del" (la tecla) no cuentan; la "y" española va en minúscula.
const spanish = (s) => { const x = s.replace(NOT_ES, ''); return /[áéíóúñ¿¡]/i.test(x) || x.split(/[^A-Za-z0-9áéíóúñü]+/).some((w) => w !== 'Y' && w !== 'Del' && ES.has(w.toLowerCase())); };
const leftovers = async (root) => [...new Set((await texts(root)).filter(spanish))];
const R = `velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect()`;
const bar = () => b.eval(`[...document.querySelectorAll('#ivs button')].map((e) => (e.classList.contains('on') ? '*' : '') + e.textContent).join(' ')`);
const lang = () => b.eval(`({ html: document.documentElement.lang, app: I18N.lang, saved: localStorage.getItem('velas.lang'), search: location.search })`);

let b;
try {
  // ---- Navegador en inglés, sin ?lang: inglés ----
  b = await launch(undefined, { port: 9490, args: MOUSE, lang: 'en-US' });
  await b.sleep(4500);
  let L = await lang();
  ok('navegador en inglés → la app en inglés (sin guardar nada)', L.html === 'en' && L.app === 'en' && L.saved === null, J(L));
  ok('la gráfica usa fechas en inglés', await b.eval(`velas.chart.options().localization.locale`) === 'en-US');
  ok('barra: Indicators, Watchlist, Stocks', await b.eval(`[cfgBtn.textContent, sideBtn.textContent, mkt.options[0].textContent].join('|')`) === 'Indicators|Watchlist|Stocks ▾');
  ok('temporalidades: semana W y año Y', (await bar()) === '1m 5m 15m 1h *4h 1D 1W 1M 1Y', await bar());
  ok('leyenda: O H L C', /^O [\d,.]+ {2}H [\d,.]+ {2}L [\d,.]+ {2}C [\d,.]+$/.test(await b.eval(`document.querySelector('.legend span').textContent`)), await b.eval(`document.querySelector('.legend span').textContent`));
  ok('estado en inglés', ['live', 'loading', 'reconnecting', 'market closed'].includes(await b.eval(`document.getElementById("status").textContent`)), await b.eval(`document.getElementById("status").textContent`));
  ok('lista inicial con secciones en inglés', await b.eval(`velas.cfg.lists.map((l) => l.name).join()`) === 'Indices,Stocks,Commodities,Crypto', await b.eval(`velas.cfg.lists.map((l) => l.name).join()`));
  let left = await leftovers();
  ok('nada en español en la página (barra, lista, dibujo, menú Acciones)', !left.length, J(left));

  await b.click('#cfgBtn'); await b.sleep(200);
  left = await leftovers('#cfg');
  ok('Indicadores: todo en inglés', !left.length && await b.eval(`[...document.querySelectorAll('#cfg h3')].map((e) => e.textContent).join()`) === 'Moving averages,Lower pane,Squeeze Momentum,ADX,Fibonacci,Chart,Your data,About', J(left));
  ok('   y el idioma marcado es English', await b.eval(`document.querySelector('#langRow .on').dataset.lang`) === 'en');
  await b.click('#cfgBtn');

  await b.click('#ivAdd'); await b.sleep(150);
  await b.type('zz'); await b.key('Enter', 'Enter', 13); await b.sleep(150);
  ok('otra temporalidad: aviso en inglés', await b.eval(`toast.textContent`) === 'Type a number and a unit: 45m, 2h, 3D, 2W, 6M, 2Y.', await b.eval(`toast.textContent`));
  await b.eval(`ivIn.value = ''; ivIn.focus()`); await b.type('2w'); await b.key('Enter', 'Enter', 13); await b.sleep(2500);
  ok('2w = 2 semanas: 2W, con su botón para guardarla', (await bar()).includes('*2W') && await b.eval(`ivSave.textContent`) === 'Save 2W to the bar', `${await bar()} | ${await b.eval(`ivSave.textContent`)}`);
  await b.eval(`ivIn.value = ''; ivIn.focus()`); await b.type('6mo'); await b.key('Enter', 'Enter', 13); await b.sleep(2500);
  ok('6mo = 6 meses', await b.eval(`velas.cfg.interval`) === '6M', await b.eval(`velas.cfg.interval`));
  left = await leftovers('#ivBox');
  ok('   el cuadro, en inglés', !left.length, J(left));
  await b.key('Escape', 'Escape', 27);
  await b.click('#ivs [data-iv="4h"]'); await b.sleep(2500);

  // Dibujos: regla y posición larga, con sus rótulos (van pintados, se leen de su geometría).
  const P = await b.eval(`(() => { const r = ${R}, D = velas.data, n = D.t.length, ts = velas.chart.timeScale(), y = (p) => r.top + velas.series.candle.priceToCoordinate(p); return { a: { x: r.left + ts.logicalToCoordinate(n - 40), y: y(D.h[n - 40]) }, c: { x: r.left + ts.logicalToCoordinate(n - 20), y: y(D.l[n - 20]) } }; })()`);
  await b.click('#tools [data-tool="rule"]'); await b.click(P.a); await b.click(P.c); await b.sleep(150);
  const rule = await b.eval(`velas.draw.geom(velas.draw.sel).txt`);
  ok('regla: "N candles"', Array.isArray(rule) && / candles · /.test(rule[1] || ''), J(rule));
  await b.click('#tools [data-tool="long"]'); await b.click({ x: P.a.x, y: (P.a.y + P.c.y) / 2 }); await b.sleep(150);
  const pos = await b.eval(`velas.draw.geom(velas.draw.sel).boxes.flatMap((B) => B.lines)`);
  ok('posición larga: Target, Stop, Long, Qty', Array.isArray(pos) && /^Target /.test(pos[0]) && /^Stop /.test(pos[1]) && /^Long · R\/R /.test(pos[2]) && /^Qty /.test(pos[3]) && !pos.some(spanish), J(pos));
  await b.click('#drawCfgBtn'); await b.sleep(150);
  left = await leftovers('#drawCfg');
  ok('opciones de la posición, en inglés', await b.eval(`dcTitle.textContent`) === 'Long position' && !left.length, J(left));
  await b.click('#drawCfgBtn');

  // Buscador: el nombre en inglés y también el de antes en español.
  await b.click('#sym'); await b.type('oil'); await b.sleep(400);
  const oil = await b.eval(`[...document.querySelectorAll('#sug .sg')].map((e) => e.dataset.s + '|' + e.querySelector('.nm').textContent + '|' + e.querySelector('.tg').textContent)`);
  ok('buscar "oil" trae USOIL, en inglés', oil.includes('$USOIL|WTI crude oil|Commodities'), J(oil));
  await b.eval(`sym.value = ''`); await b.type('petroleo'); await b.sleep(400);
  ok('"petroleo" también', await b.eval(`[...document.querySelectorAll('#sug .sg')].some((e) => e.dataset.s === '$USOIL')`));
  await b.key('Escape', 'Escape', 27); await b.eval(`sym.blur()`);

  // Lista: menú del clic derecho y los botones de cada renglón.
  await b.click('#lists .it[data-s="BTCUSDT"]', { button: 'right' }); await b.sleep(150);
  ok('menú de la lista: Open in a new tab', await b.eval(`!menu.hidden && menu.textContent`) === 'Open in a new tab');
  await b.key('Escape', 'Escape', 27);
  left = await leftovers('#side');
  ok('la lista, en inglés', !left.length, J(left));
  ok('sin errores', !b.errors().length, J(b.errors()));

  // Cambiar a español: queda guardado y vuelve a abrir en español.
  await b.click('#cfgBtn'); await b.sleep(150);
  await b.eval(`langRow.scrollIntoView({ block: 'center' })`); await b.sleep(150); // al final del panel
  await b.click('#langRow [data-lang="es"]'); await b.sleep(4500);
  L = await lang();
  ok('Español: guardado y en español', L.html === 'es' && L.app === 'es' && L.saved === 'es' && await b.eval(`cfgBtn.textContent`) === 'Indicadores', J(L));
  await b.send('Page.reload'); await b.sleep(4000);
  L = await lang();
  ok('   y sigue en español al recargar, aunque el navegador esté en inglés', L.app === 'es' && await b.eval(`sideBtn.textContent`) === 'Lista' && (await bar()).endsWith('1S 1M 1A'), J(L));
  await b.close(); b = null;

  // ---- Navegador en español con ?lang=en: manda la dirección, y queda guardado ----
  b = await launch(withLang('en'), { port: 9491, args: MOUSE });
  await b.sleep(4000);
  L = await lang();
  ok('?lang=en gana al navegador en español y se guarda', L.app === 'en' && L.saved === 'en' && await b.eval(`cfgBtn.textContent`) === 'Indicators', J(L));
  left = await leftovers();
  ok('   nada en español', !left.length, J(left));
  await b.send('Page.navigate', { url: URL_ }); await b.sleep(4000);
  L = await lang();
  ok('   sin ?lang, lo guardado gana al navegador', L.app === 'en' && !L.search, J(L));
  await b.click('#cfgBtn'); await b.sleep(150);
  await b.eval(`langRow.scrollIntoView({ block: 'center' })`); await b.sleep(150); // al final del panel
  await b.click('#langRow [data-lang="es"]'); await b.sleep(4000);
  ok('   y English → Español desde el panel', (await lang()).app === 'es');
  await b.close(); b = null;

  // ---- Navegador en español: como siempre ----
  b = await launch(undefined, { port: 9492, args: MOUSE, lang: 'es-CO' });
  await b.sleep(4500);
  L = await lang();
  ok('navegador en español → español, sin guardar nada', L.html === 'es' && L.app === 'es' && L.saved === null, J(L));
  ok('   la gráfica con fechas en español', await b.eval(`velas.chart.options().localization.locale`) === 'es');
  ok('   textos de siempre', await b.eval(`[cfgBtn.textContent, sideBtn.textContent, mkt.options[0].textContent, secAdd.textContent, document.querySelector('#tools [data-tool="line"]').title].join('|')`)
    === 'Indicadores|Lista|Acciones ▾|+ sección|Línea de A a B (Alt+T): un clic en cada extremo, o arrastra. Con Mayús queda horizontal');
  ok('   temporalidades 1S y 1A', (await bar()) === '1m 5m 15m 1h *4h 1D 1S 1M 1A', await bar());
  ok('   leyenda A Máx Mín C', /^A .+ Máx .+ Mín .+ C /.test(await b.eval(`document.querySelector('.legend span').textContent`)));
  ok('   lista inicial en español', await b.eval(`velas.cfg.lists.map((l) => l.name).join()`) === 'Índices,Acciones,Materias primas,Cripto');
  ok('   el menú Acciones, en español', await b.eval(`[...mkt.querySelectorAll('optgroup')].map((g) => g.label).join() + '|' + mkt.querySelector('[value="$GOLD"]').textContent`) === 'Acciones,Índices,Materias primas,Divisas|GOLD · Oro');
  await b.click('#cfgBtn'); await b.sleep(150);
  ok('   Indicadores en español, con Español marcado', await b.eval(`[...document.querySelectorAll('#cfg h3')].map((e) => e.textContent).join() + '|' + document.querySelector('#langRow .on').dataset.lang`) === 'Medias móviles,Panel de abajo,Squeeze Momentum,ADX,Fibonacci,Gráfica,Tus datos,Acerca de|es');
  ok('   sin errores', !b.errors().length, J(b.errors()));
  await b.close(); b = null;

  // ---- Teléfono en inglés: la barra cabe ----
  b = await launch(undefined, { port: 9493, phone: { w: 360, h: 800, dpr: 3 }, lang: 'en-US' });
  await b.sleep(4500);
  const fit = await b.eval(`(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); return { app: I18N.lang, doc: document.documentElement.scrollWidth, iw: innerWidth, side: Math.round(r('sideBtn').right), cfg: Math.round(r('cfgBtn').right), row: Math.round(r('sideBtn').top) === Math.round(r('cfgBtn').top) }; })()`);
  ok('teléfono 360: en inglés y la barra no se sale', fit.app === 'en' && fit.doc <= fit.iw && fit.side <= fit.iw && fit.cfg <= fit.iw && fit.row, J(fit));
  await b.shot('idioma-telefono-en');
  await b.close(); b = null;
} finally { if (b) await b.close(); }
done();
