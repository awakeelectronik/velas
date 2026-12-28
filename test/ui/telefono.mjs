// Teléfono Android emulado (táctil): que todo quepa, se pueda tocar con el dedo y el gesto de atrás
// cierre lo abierto. Corre en 360x800 y 412x915.  node test/ui/telefono.mjs   (VELAS_URL=… para el sitio)
import { launch, ok, done, J } from './cdp.mjs';

const R = `velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect()`;
const SIZES = [{ w: 360, h: 800, dpr: 3 }, { w: 412, h: 915, dpr: 2.625 }];

async function suite({ w, h, dpr }, port) {
  const T = `[${w}x${h}]`;
  const b = await launch(undefined, { port, phone: { w, h, dpr } });
  const st = () => b.eval(`({ sym: velas.cfg.symbol, iv: velas.cfg.interval, tab: velas.cfg.tab, n: velas.data.ms.length, tabs: velas.cfg.tabs.map((t) => t.s).join(), side: !document.getElementById('side').hidden, cfg: !document.getElementById('cfg').hidden, dc: !document.getElementById('drawCfg').hidden, menu: !document.getElementById('menu').hidden, tool: velas.draw.tool, hist: history.length, armed: !!(history.state && history.state.velas), draws: velas.draw.list.length })`);
  // lo que se puede tocar dentro de un contenedor y mide menos que el dedo
  const small = (root, minW = 32, minH = 32) => b.eval(`[...document.querySelectorAll(${J(root)})].flatMap((r) => [...r.querySelectorAll('button, select, input, .it, .tab')]).filter((e) => { const q = e.getBoundingClientRect(); if (!q.width || getComputedStyle(e).visibility === 'hidden') return false; const tgt = e.closest('label') || e; const t = tgt.getBoundingClientRect(); return t.width < ${minW} - 0.5 || t.height < ${minH} - 0.5; }).map((e) => (e.id || e.dataset.tool || e.dataset.act || e.dataset.iv || e.dataset.k || e.dataset.o || e.className || e.tagName) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))`);
  const inside = (sel) => b.eval(`(() => { const e = document.querySelector(${J(sel)}), r = e.getBoundingClientRect(); return { ok: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && e.scrollWidth <= e.clientWidth + 1, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], sw: e.scrollWidth, cw: e.clientWidth }; })()`);
  const item = async (sym) => { await b.eval(`document.querySelector('#lists .it[data-s="${sym}"]').scrollIntoView({ block: 'center' })`); await b.sleep(120); return b.box(`#lists .it[data-s="${sym}"]`); }; // la lista es más larga que la pantalla
  const back = async () => { await b.eval(`history.back()`); await b.sleep(250); };
  const pt = (k, f, dy = 0) => b.eval(`(() => { const r = ${R}, D = velas.data, i = D.t.length - 1 - ${k}; return { x: r.left + velas.chart.timeScale().logicalToCoordinate(i), y: r.top + velas.series.candle.priceToCoordinate(D.${f}[i]) + ${dy} }; })()`);
  try {
    await b.sleep(4500);
    // ---- disposición ----
    const lay = await b.eval(`(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const t = q('#tabs'), bar = q('#bar'), c = q('#chart'), tl = q('#tools'); return { iw: innerWidth, ih: innerHeight, doc: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight, tabsH: t.height, barTop: bar.top, barH: bar.height, chartTop: c.top, chartH: c.height, chartW: c.width, toolsB: tl.bottom, chartB: c.bottom, coarse: matchMedia('(pointer: coarse)').matches, theme: document.querySelector('meta[name=theme-color]').content, bg: getComputedStyle(document.body).backgroundColor }; })()`);
    ok(`${T} se comporta como teléfono táctil y nada desborda la pantalla`, lay.coarse && lay.doc === w && lay.docH === h && lay.barTop === lay.tabsH && lay.chartTop === lay.barTop + lay.barH && Math.abs(lay.chartB - h) < 1, J(lay));
    ok(`${T} la gráfica se queda con casi toda la pantalla`, lay.chartH > h * 0.82 && lay.chartW === w && lay.toolsB < lay.chartB - 150, J(lay));
    ok(`${T} la barra de estado de Android toma el color del borde superior`, lay.theme === '#0d1117' && lay.bg === 'rgb(13, 17, 23)', J([lay.theme, lay.bg]));
    let sm = await small('#tabs, #bar, #tools');
    ok(`${T} pestañas, barra y herramientas: todo del tamaño del dedo`, sm.length === 0, J(sm));
    // ---- muesca y barra de gestos; la gráfica con los dedos ----
    const sa = await b.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 32, bottom: 24, left: 0, right: 0 } });
    if (!sa.error) {
      await b.sleep(400);
      const safe = await b.eval(`({ tabsTop: document.querySelector('#tabList .tab').getBoundingClientRect().top, chartB: document.getElementById('chart').getBoundingClientRect().bottom, ih: innerHeight })`);
      ok(`${T} con muesca arriba y barra de gestos abajo, nada queda debajo de ellas`, safe.tabsTop >= 32 && safe.chartB <= safe.ih - 24 + 0.5, J(safe));
      await b.send('Emulation.setSafeAreaInsetsOverride', { insets: {} }); await b.sleep(300);
    } else console.log(`${T} (este Chromium no emula la zona segura: sin probar)`);
    const q = () => b.eval(`(() => { const r = velas.chart.timeScale().getVisibleLogicalRange(); return { from: r.from, to: r.to, bs: velas.chart.timeScale().options().barSpacing, zoom: visualViewport.scale, top: document.scrollingElement.scrollTop }; })()`);
    const g0 = await q(), gy = lay.chartTop + lay.chartH * 0.35;
    await b.swipe({ x: w * 0.7, y: gy }, { x: w * 0.3, y: gy }, 10);
    const g1 = await q();
    ok(`${T} un dedo desplaza la gráfica`, g1.from > g0.from + 5 && Math.abs(g1.bs - g0.bs) < 0.01, J([g0, g1]));
    await b.touch('touchStart', [{ x: w * 0.4, y: gy, id: 0 }, { x: w * 0.55, y: gy, id: 1 }]);
    for (let k = 1; k <= 8; k++) await b.touch('touchMove', [{ x: w * 0.4 - 7 * k, y: gy, id: 0 }, { x: w * 0.55 + 7 * k, y: gy, id: 1 }]);
    await b.touch('touchEnd', []); await b.sleep(400);
    const g2 = await q();
    ok(`${T} dos dedos amplían la gráfica, no la página`, g2.bs > g1.bs * 1.5 && g2.zoom === 1, J(g2));
    await b.swipe({ x: w * 0.5, y: gy }, { x: w * 0.5, y: gy + 200 }, 10);
    ok(`${T} arrastrar hacia abajo no mueve ni recarga la página`, (await q()).top === 0 && (await b.eval(`velas.data.ms.length`)) > 500);
    await b.tap('#viewBtn'); await b.sleep(300);
    const g3 = await q();
    ok(`${T} ↺ devuelve la vista`, Math.abs(g3.to - g0.to) < 0.6 && Math.abs(g3.bs - g0.bs) < 0.2, J(g3));
    let s = await st();
    ok(`${T} carga y no deja nada armado en el historial`, s.n > 500 && !s.armed && !s.side, J(s));
    const hist0 = s.hist;

    // ---- pestañas ----
    await b.tap('#tabAdd'); await b.sleep(2200);
    await b.eval(`velas.tabs.open('$ECOPETROL.CL')`); await b.sleep(2500);
    s = await st();
    const act = await b.eval(`(() => { const t = document.querySelector('#tabList .tab.on'), k = t.querySelector('.tk'), x = t.querySelector('button').getBoundingClientRect(), l = document.getElementById('tabList').getBoundingClientRect(), r = t.getBoundingClientRect(); return { text: k.textContent, cut: k.scrollWidth > k.clientWidth, xw: x.width, xh: x.height, visible: r.left >= l.left - 1 && r.right <= l.right + 1 }; })()`);
    ok(`${T} + abre una pestaña y la que se ve muestra su nombre completo, aunque sea largo`, s.tabs === 'BTCUSDT,BTCUSDT,$ECOPETROL.CL' && s.tab === 2 && act.text === 'ECOPETROL.CL' && !act.cut && act.visible && act.xw >= 32 && act.xh >= 32, J({ s, act }));
    await b.tap('#tabList .tab.on button');
    for (const x of ['ETHUSDT', 'SOLUSDT', '$AAPL', 'LTCUSDT']) { await b.eval(`velas.tabs.open(${J(x)})`); await b.sleep(1700); }
    const strip = await b.eval(`(() => { const l = document.getElementById('tabList'), on = document.querySelector('#tabList .tab.on').getBoundingClientRect(), lr = l.getBoundingClientRect(), a = document.getElementById('tabAdd').getBoundingClientRect(); return { n: l.children.length, scroll: l.scrollWidth > l.clientWidth, onVisible: on.left >= lr.left - 1 && on.right <= lr.right + 1, addR: a.right, page: document.documentElement.scrollWidth }; })()`);
    ok(`${T} con seis pestañas la tira se recorre; la que se ve y el + siguen a la vista`, strip.n === 6 && strip.scroll && strip.onVisible && strip.addR <= w && strip.page === w, J(strip));
    await b.swipe({ x: w - 80, y: 20 }, { x: 60, y: 20 }); await b.swipe({ x: 80, y: 20 }, { x: w - 60, y: 20 });
    const first = await b.box('#tabList .tab:nth-child(1)');
    ok(`${T} y se recorre con el dedo`, first.l >= 0 && first.r <= w, J(first));
    await b.tap('#tabList .tab:nth-child(1)');
    s = await st();
    ok(`${T} tocar una pestaña cambia a ella, con sus velas`, s.tab === 0 && s.sym === 'BTCUSDT' && s.n > 500, J(s));

    // ---- lista (cajón) y gesto de atrás ----
    await b.tap('#sideBtn');
    s = await st();
    const side = await inside('#side');
    ok(`${T} la lista abre como cajón dentro de la pantalla y deja armado el "atrás"`, s.side && s.armed && s.hist === hist0 + 1 && side.ok, J({ s, side }));
    sm = await small('#side');
    ok(`${T} lista: renglones y botones del tamaño del dedo`, sm.length === 0, J(sm));
    await back(); s = await st();
    ok(`${T} "atrás" cierra la lista (no sale de la app)`, !s.side && !s.armed && s.sym === 'BTCUSDT' && s.n > 500, J(s));
    await b.tap('#sideBtn'); await b.tap('#sideBtn'); await b.sleep(300); s = await st();
    ok(`${T} cerrada a mano, no queda nada en el historial`, !s.side && !s.armed && s.hist === hist0 + 1, J(s));
    await b.tap('#sideBtn');
    const sc = await b.eval(`(() => { const l = document.getElementById('lists'); return { sh: l.scrollHeight, ch: l.clientHeight }; })()`);
    const last = await b.box('#lists .sec:last-child .it:last-child');
    if (sc.sh > sc.ch) { await b.swipe({ x: w - 120, y: h - 200 }, { x: w - 120, y: 300 }, 10); }
    const last2 = await b.box('#lists .sec:last-child .it:last-child');
    ok(`${T} la lista se recorre con el dedo hasta el último símbolo`, sc.sh <= sc.ch ? last.b <= h : last2.b <= h && last2.t < last.t, J({ sc, antes: last.b, ahora: last2.b }));
    await b.tap(await item('SOLUSDT')); await b.sleep(2200); s = await st();
    ok(`${T} tocar un símbolo lo abre y cierra el cajón`, s.sym === 'SOLUSDT' && !s.side && !s.armed && s.n > 500, J(s));
    await b.tap('#sideBtn');
    const eth = await item('ETHUSDT');
    await b.tap(eth, 900); s = await st();
    const menu = await inside('#menu');
    ok(`${T} dejar el dedo sobre un símbolo ofrece la pestaña nueva, sin abrirlo`, s.menu && menu.ok && menu.r[3] < eth.y && s.sym === 'SOLUSDT' && s.side, J({ s, menu }));
    ok(`${T}    y el botón del menú es del tamaño del dedo`, (await small('#menu', 44, 32)).length === 0, J(await small('#menu', 44, 32)));
    await back(); s = await st();
    ok(`${T}    "atrás" cierra primero el menú…`, !s.menu && s.side && s.armed, J(s));
    await back(); s = await st();
    ok(`${T}    …y después la lista`, !s.menu && !s.side && !s.armed, J(s));
    await b.tap('#sideBtn'); await b.tap(await item('ETHUSDT'), 900); await b.tap('#menu button'); await b.sleep(2300);
    s = await st();
    ok(`${T}    elegirlo abre la pestaña y cierra todo`, s.sym === 'ETHUSDT' && s.tab === 6 && !s.side && !s.menu && !s.armed && s.n > 500, J(s));
    await b.tap('#tabList .tab.on button'); await b.sleep(300);

    // ---- indicadores ----
    await b.tap('#cfgBtn'); s = await st();
    let pan = await inside('#cfg');
    ok(`${T} el panel de indicadores cabe en la pantalla, sin desbordarse por dentro`, s.cfg && s.armed && pan.ok, J(pan));
    sm = await small('#cfg');
    ok(`${T}    y sus controles son del tamaño del dedo`, sm.length === 0, J(sm));
    const over = await b.eval(`[...document.querySelectorAll('#cfg input, #cfg select, #cfg button')].filter((e) => { const r = e.getBoundingClientRect(), p = document.getElementById('cfg').getBoundingClientRect(); return r.width && (r.right > p.right - 4 || r.left < p.left + 4); }).map((e) => e.dataset.k || e.id)`);
    ok(`${T}    ninguno queda cortado por el borde`, over.length === 0, J(over));
    await b.eval(`document.querySelector('#cfg [data-k="volume"]').scrollIntoView({ block: 'center' })`); await b.sleep(150);
    const v0 = await b.eval(`velas.cfg.volume`);
    await b.tap('#cfg [data-k="volume"]'); await b.sleep(300);
    ok(`${T}    una casilla responde al toque`, (await b.eval(`velas.cfg.volume`)) === !v0);
    await b.tap('#cfg [data-k="volume"]'); await b.sleep(300);
    await back(); s = await st();
    ok(`${T}    "atrás" lo cierra`, !s.cfg && !s.armed, J(s));

    // ---- ojo: ocultar el panel de Squeeze y ADX ----
    const eye = () => b.eval(`(() => { const q = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }; return { n: velas.chart.panes().length, h: velas.chart.panes()[0].getHeight(), e: q(document.getElementById('indBtn')), g: q(document.querySelector('.legend.ind')), axis: velas.chart.panes()[1] ? q(velas.chart.panes()[1].getHTMLElement().cells[2]).l : 0 }; })()`);
    const e0 = await eye();
    ok(`${T} el ojo del panel de abajo es del tamaño del dedo y no pisa la leyenda, ni ella el eje`, e0.n === 2 && e0.g.r <= e0.axis && e0.e.r - e0.e.l >= 32 && e0.e.b - e0.e.t >= 32 && e0.e.r <= e0.g.l, J(e0));
    await b.tap('#indBtn'); await b.sleep(300);
    const e1 = await eye();
    ok(`${T}    un toque lo oculta y el precio gana ese alto`, e1.n === 1 && e1.h > e0.h * 1.3 && e1.e.b <= h && e1.e.b - e1.e.t >= 32, J(e1));
    await b.tap('#indBtn'); await b.sleep(300);
    ok(`${T}    y otro lo devuelve`, (await eye()).n === 2 && Math.abs((await eye()).h - e0.h) < 2, J(await eye()));

    // ---- dibujo con el dedo ----
    const a = await pt(40, 'h', -30), c = await pt(12, 'l', 30), mid = { x: (a.x + c.x) / 2, y: Math.min(a.y, c.y) - 40 };
    await b.tap('#tools [data-tool="line"]'); s = await st();
    ok(`${T} armar una herramienta deja listo el "atrás"; "atrás" la suelta`, s.tool === 'line' && s.armed, J(s));
    await back(); s = await st();
    ok(`${T}    (suelta)`, s.tool === null && !s.armed, J(s));
    const put = async (tool, from, to) => { await b.tap(`#tools [data-tool="${tool}"]`); if (to) await b.swipe(from, to); else await b.tap(from); await b.sleep(150); };
    await put('line', a, c);
    await put('hline', { x: mid.x, y: a.y + 12 });
    await put('rect', { x: a.x + 10, y: a.y + 30 }, { x: c.x - 10, y: c.y - 30 });
    await put('rule', { x: a.x + 20, y: c.y + 10 }, { x: c.x + 20, y: c.y + 60 });
    await put('ret', { x: a.x + 10, y: a.y + 50 }, { x: a.x + 70, y: a.y + 130 }); // a la derecha de la paleta, que en 360x800 baja hasta acá
    await put('phy', { x: c.x - 40, y: c.y - 20 }, { x: c.x - 10, y: c.y - 90 });
    await b.tap('#tools [data-tool="text"]'); await b.tap(await b.eval(`(() => { const r = ${R}; return { x: r.left + 70, y: r.top + r.height * 0.9 }; })()`)); await b.sleep(200);
    const ed = await inside('#drawText');
    ok(`${T} el campo del texto aparece dentro de la pantalla`, ed.ok && (await b.eval(`document.activeElement.id`)) === 'drawText', J(ed));
    await b.type('Zona'); await b.key('Enter', 'Enter', 13); await b.sleep(250);
    s = await st();
    const kinds = await b.eval(`velas.draw.list.map((d) => d.k).join()`);
    ok(`${T} las siete herramientas se ponen con el dedo`, kinds === 'line,hline,rect,rule,ret,phy,text' && s.tool === null && !s.armed, kinds + ' ' + J(s));
    await b.shot(`tel-${w}-dibujos`);
    // seleccionar tocando, mover arrastrando, opciones y borrar
    // la línea horizontal, lejos de los demás dibujos (a la derecha, junto al eje)
    const hl = await b.eval(`(() => { const g = velas.draw.geom(velas.draw.list[1]), r = ${R}; return { x: r.left + r.width - 26, y: r.top + g.y1 }; })()`);
    await b.tap(hl); await b.sleep(150);
    ok(`${T} tocar un dibujo lo selecciona y aparecen ⚙ y ✕`, await b.eval(`!!velas.draw.sel && velas.draw.sel.k === 'hline' && !document.getElementById('drawDel').hidden && !document.getElementById('drawCfgBtn').hidden`), await b.eval(`velas.draw.sel && velas.draw.sel.k`));
    const before = await b.eval(`velas.draw.sel.p1`);
    await b.swipe(hl, { x: hl.x - 4, y: hl.y + 36 }); await b.sleep(150);
    ok(`${T}    y arrastrándolo, se mueve`, (await b.eval(`velas.draw.sel.p1`)) < before, J([before, await b.eval(`velas.draw.sel.p1`)]));
    await b.tap('#drawCfgBtn'); s = await st();
    pan = await inside('#drawCfg');
    ok(`${T} las opciones del dibujo caben en la pantalla`, s.dc && s.armed && pan.ok, J(pan));
    sm = await small('#drawCfg');
    ok(`${T}    con controles del tamaño del dedo`, sm.length === 0, J(sm));
    await b.tap('#drawCfg [data-for="hline"] [data-o="lab"]'); await b.sleep(200);
    ok(`${T}    y responden al toque`, (await b.eval(`velas.draw.sel.lab`)) === false);
    await back(); s = await st();
    ok(`${T}    "atrás" las cierra y el dibujo sigue seleccionado`, !s.dc && !s.armed && await b.eval(`!!velas.draw.sel`), J(s));
    await b.tap('#drawDel'); s = await st();
    ok(`${T} ✕ borra el dibujo seleccionado`, s.draws === 6, J(s));

    // ---- con el dedo, la cruz sigue al punto que se pone o se mueve (el dedo lo tapa) ----
    await b.eval(`(() => { const c = velas.chart, clear = c.clearCrosshairPosition.bind(c); c.subscribeCrosshairMove((p) => { window.__cx = p.point ? { y: p.point.y, t: p.time } : null; }); c.clearCrosshairPosition = () => { window.__cx = null; clear(); }; })()`); // quitarla no avisa a los suscritos
    const cx = () => b.eval(`window.__cx || null`);
    const fp = await b.eval(`(() => { const d = velas.draw.list.find((x) => x.k === 'ret'), g = velas.draw.geom(d), r = ${R}; return { x: r.left + g.x1, y: r.top + g.y1 }; })()`);
    await b.tap(fp); await b.sleep(150);
    ok(`${T} tocar el punto de un Fibonacci lo selecciona`, await b.eval(`!!velas.draw.sel && velas.draw.sel.k === 'ret'`), await b.eval(`velas.draw.sel && velas.draw.sel.k`));
    await b.touch('touchStart', [{ x: fp.x, y: fp.y }]);
    for (let k = 1; k <= 8; k++) await b.touch('touchMove', [{ x: fp.x - k, y: fp.y + 5 * k }]);
    await b.sleep(150);
    let c1 = await cx();
    const py = await b.eval(`velas.series.candle.priceToCoordinate(velas.draw.sel.p1)`);
    await b.touch('touchEnd', []); await b.sleep(200);
    let c2 = await cx();
    ok(`${T}    al arrastrar su punto, la cruz marca el precio donde queda`, c1 && c1.t != null && Math.abs(c1.y - py) < 1.5, J({ c1, py }));
    ok(`${T}    y al soltar se quita`, c2 === null, J(c2));
    await b.tap('#tools [data-tool="line"]');
    const nq = { x: fp.x + 60, y: fp.y - 60 };
    await b.touch('touchStart', [{ x: nq.x, y: nq.y }]);
    for (let k = 1; k <= 8; k++) await b.touch('touchMove', [{ x: nq.x + 4 * k, y: nq.y + 6 * k }]);
    await b.sleep(150);
    c1 = await cx();
    await b.touch('touchEnd', []); await b.sleep(200);
    c2 = await cx();
    ok(`${T}    y al trazar uno nuevo, también`, c1 && c1.t != null && c2 === null && await b.eval(`velas.draw.list.length`) === 7, J({ c1, c2 }));
    await b.tap('#drawDel');

    // ---- el cursor (dedo quieto) también da la fecha a futuro ----
    await b.eval(`velas.chart.subscribeCrosshairMove((p) => { window.__ct = p.time; })`);
    const fut = await b.eval(`(() => { const r = ${R}, n = velas.data.t.length, ts = velas.chart.timeScale(); return { x0: r.left + ts.logicalToCoordinate(n - 6), x1: r.left + ts.logicalToCoordinate(n + 2), y: r.top + r.height * 0.75, t: velas.data.t[n - 1] + 3 * 14400, w: r.width }; })()`);
    await b.touch('touchStart', [{ x: fut.x0, y: fut.y }]); await b.sleep(700);
    for (let k = 1; k <= 8; k++) await b.touch('touchMove', [{ x: fut.x0 + (fut.x1 - fut.x0) * k / 8, y: fut.y }]);
    await b.sleep(200);
    const ct = await b.eval(`window.__ct === undefined ? null : window.__ct`);
    await b.shot(`tel-${w}-futuro`);
    await b.touch('touchEnd', []); await b.sleep(200);
    ok(`${T} con el dedo quieto sale el cursor, y más allá de la última vela da la fecha que tendrá`, fut.x1 < fut.w && ct === fut.t, J({ ct, espera: fut.t }));
    await b.tap({ x: 30, y: fut.y + 40 }); // suelta el cursor

    // ---- apaisado ----
    await b.metrics(h, w, dpr, true); await b.sleep(900);
    const land = await b.eval(`(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const wk = q('#work'), tl = q('#tools'); const bt = [...document.querySelectorAll('#tools button')].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()); return { iw: innerWidth, ih: innerHeight, doc: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight, toolsIn: tl.top >= wk.top && tl.bottom <= wk.bottom, btns: bt.length, btnsIn: bt.every((r) => r.top >= wk.top && r.bottom <= wk.bottom && r.height >= 32 && r.width >= 32), chartH: q('#chart').height }; })()`);
    ok(`${T} apaisado: nada desborda y todas las herramientas quedan a la vista`, land.iw === h && land.doc === h && land.docH === w && land.toolsIn && land.btnsIn && land.btns >= 7 && land.chartH > w * 0.6, J(land));
    await b.eval(`(() => { const D = velas.data, n = D.t.length; velas.draw.list.push({ k: 'text', t1: D.ms[n - 20] / 1000, p1: D.h[n - 20], t2: D.ms[n - 20] / 1000, p2: D.h[n - 20], color: '#c9d1dc', size: 13, text: 'Apaisado' }); velas.chart.timeScale().scrollToPosition(velas.chart.timeScale().scrollPosition(), false); })()`); await b.sleep(250);
    await b.tap(await b.eval(`(() => { const L = velas.draw.list, g = velas.draw.geom(L[L.length - 1]), r = ${R}; return { x: r.left + (g.xa + g.xb) / 2, y: r.top + g.y1 }; })()`)); await b.sleep(200);
    await b.tap('#drawCfgBtn'); s = await st();
    pan = await inside('#drawCfg');
    const wk = await b.box('#work');
    ok(`${T}    las opciones de un dibujo también caben`, s.dc && pan.ok && pan.r[1] >= wk.t && pan.r[3] <= wk.b + 0.5, J({ pan, wk: [wk.t, wk.b] }));
    await b.shot(`tel-${w}-apaisado`);
    await back();
    await b.tap('#cfgBtn'); pan = await inside('#cfg');
    ok(`${T}    y el panel de indicadores, con desplazamiento`, pan.ok && await b.eval(`(() => { const e = document.getElementById('cfg'); return e.scrollHeight > e.clientHeight; })()`), J(pan));
    await back();
    await b.metrics(w, h, dpr, true); await b.sleep(700);
    s = await st();
    ok(`${T} de vuelta en vertical todo sigue en su sitio`, !s.cfg && !s.dc && !s.armed && s.n > 500 && (await b.eval(`document.documentElement.scrollWidth`)) === w, J(s));

    console.log(`${T} errores:`, J(b.errors()));
    ok(`${T} sin errores en consola`, b.errors(/Ping received after close/).length === 0);
  } finally { await b.close(); }
}

let port = 9430;
for (const size of SIZES) await suite(size, port++);
done();
