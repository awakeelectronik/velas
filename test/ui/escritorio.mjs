// Escritorio (mouse y teclado): pestañas, menú de clic derecho, dibujo, fecha a futuro, indicadores.
// node test/ui/escritorio.mjs   (VELAS_URL=… para el sitio publicado)
import { launch, ok, done, J, MOUSE } from './cdp.mjs';

const R = `velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect()`;
const b = await launch(undefined, { port: 9440, args: MOUSE });
const st = () => b.eval(`({ sym: velas.cfg.symbol, iv: velas.cfg.interval, tab: velas.cfg.tab, n: velas.data.ms.length, shown: velas.series.candle.data().length, tabs: velas.cfg.tabs.map((t) => t.s + ' ' + t.iv).join(','), status: document.getElementById('status').textContent, title: document.querySelector('.legend b').textContent, hist: history.length })`);
const tabsTxt = () => b.eval(`[...document.querySelectorAll('#tabList .tab')].map((e) => (e.classList.contains('on') ? '*' : '') + e.children[0].textContent + ' ' + e.children[1].textContent).join(' | ')`);
const view = () => b.eval(`(() => { const r = velas.chart.timeScale().getVisibleLogicalRange(), ps = velas.chart.priceScale('right', 0), v = ps.getVisibleRange(); return { from: r && r.from, to: r && r.to, auto: ps.options().autoScale, lo: v && v.from, hi: v && v.to }; })()`);
const tab = (i) => `#tabList .tab:nth-child(${i})`;
const item = (s) => `#lists .it[data-s="${s}"]`;
const near = (a, c, tol) => Math.abs(a - c) <= tol;
const pane = (fx, fy) => b.eval(`(() => { const r = ${R}; return { x: r.left + r.width * ${fx}, y: r.top + r.height * ${fy} }; })()`);
const drag = async (a, c, mod = 0) => {
  await b.mouse('mouseMoved', a.x, a.y, { modifiers: mod }); await b.mouse('mousePressed', a.x, a.y, { button: 'left', buttons: 1, clickCount: 1, modifiers: mod });
  for (let k = 1; k <= 6; k++) await b.mouse('mouseMoved', a.x + (c.x - a.x) * k / 6, a.y + (c.y - a.y) * k / 6, { button: 'left', buttons: 1, modifiers: mod });
  await b.mouse('mouseReleased', c.x, c.y, { button: 'left', clickCount: 1, modifiers: mod }); await b.sleep(180);
};
const list = () => b.eval('velas.draw.list');
try {
  await b.sleep(4500);
  ok('(se emula un equipo con mouse)', await b.eval(`matchMedia('(hover: hover)').matches && matchMedia('(pointer: fine)').matches`));
  let s = await st();
  const hist0 = s.hist;
  ok('arranca con una pestaña y la gráfica cargada', (await tabsTxt()) === '*BTC 4h' && s.n > 500 && s.shown === s.n && s.status === 'en vivo', J(s));
  let v = await view();
  ok('   últimas velas a la derecha, con su margen', near(v.to, s.n + 6, 0.6) && v.auto, J(v));

  // ---- pestañas ----
  await b.click('#tabAdd', { wait: 0 }); s = await st();
  ok('+ abre otra pestaña, vacía mientras carga', s.tab === 1 && s.n === 0 && s.title === 'BTCUSDT · 4h', J(s));
  await b.sleep(2500);
  await b.type('sol'); await b.key('Enter', 'Enter', 13); await b.sleep(2500);
  await b.eval(`document.querySelector('#ivs [data-iv="1h"]').click()`); await b.sleep(2500);
  s = await st();
  ok('símbolo y temporalidad son de cada pestaña', s.tabs === 'BTCUSDT 4h,SOLUSDT 1h' && (await tabsTxt()) === 'BTC 4h | *SOL 1h', J(s));
  await b.eval(`velas.chart.timeScale().setVisibleLogicalRange({ from: 700, to: 800 })`); await b.sleep(150);
  const ax = await b.eval(`(() => { const r = velas.chart.panes()[0].getHTMLElement().cells[2].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await drag(ax, { x: ax.x, y: ax.y + 70 });
  const v2 = await view();
  await b.click(tab(1), { wait: 0 }); s = await st();
  ok('volver a una pestaña ya vista es inmediato', s.sym === 'BTCUSDT' && s.iv === '4h' && s.n > 500 && s.shown === s.n, J(s));
  await b.sleep(1500); s = await st();
  ok('   y queda en vivo', s.status === 'en vivo', s.status);
  await b.click(tab(2)); v = await view();
  ok('la otra vuelve con su zoom y su escala de precio', v2.auto === false && near(v.from, v2.from, 0.6) && near(v.to, v2.to, 0.6) && v.auto === false && near(v.lo, v2.lo, Math.abs(v2.hi - v2.lo) * 0.01), J({ antes: v2, ahora: v }));
  const eth = await b.box(item('ETHUSDT'));
  await b.click(eth, { button: 'right' });
  ok('clic derecho en la lista ofrece la pestaña nueva', await b.eval(`!document.getElementById('menu').hidden && document.getElementById('menu').textContent.trim() === 'Abrir en una pestaña nueva' && document.querySelector('.it.ctx').title === 'ETHUSDT'`));
  await b.key('Escape', 'Escape', 27);
  ok('   Esc lo cierra', await b.eval(`document.getElementById('menu').hidden && velas.cfg.tabs.length === 2`));
  await b.click(eth, { button: 'right' }); await b.click('#menu button'); await b.sleep(2500); s = await st();
  ok('   elegirlo abre la pestaña y carga', s.tab === 2 && s.sym === 'ETHUSDT' && s.iv === '1h' && s.n > 500 && s.shown === s.n, J(s));
  await b.click(item('$AAPL'), { button: 'middle' }); await b.sleep(3000); s = await st();
  ok('botón del medio: pestaña nueva, también con la bolsa', s.tab === 3 && s.sym === '$AAPL' && s.n > 100 && /mercado cerrado|en vivo|dato de hace/.test(s.status), J(s));
  await b.click(item('LTCUSDT')); await b.sleep(2300); s = await st();
  ok('un clic normal abre en la pestaña que se ve', s.tab === 3 && s.tabs.endsWith('LTCUSDT 1h') && s.tabs.split(',').length === 4, J(s));
  await b.click(tab(4), { button: 'middle' }); s = await st();
  ok('botón del medio sobre una pestaña la cierra y queda la vecina', s.tabs === 'BTCUSDT 4h,SOLUSDT 1h,ETHUSDT 1h' && s.tab === 2 && s.n > 500, J(s));
  const t1 = await b.box(tab(1)); await b.mouse('mouseMoved', t1.x, t1.y); await b.sleep(80);
  await b.click(`${tab(1)} button`); s = await st();
  ok('× en otra pestaña la cierra sin mover la que se ve', s.tabs === 'SOLUSDT 1h,ETHUSDT 1h' && s.tab === 1 && s.sym === 'ETHUSDT', J(s));
  await b.key('1', 'Digit1', 49, 1); s = await st();
  ok('Alt+1 va a la primera', s.tab === 0 && s.sym === 'SOLUSDT' && s.n > 500, J(s));
  const pm = await pane(0.5, 0.5); await b.mouse('mouseMoved', pm.x, pm.y); await b.mouse('mouseMoved', pm.x + 4, pm.y + 3); await b.sleep(150);
  await b.key('n', 'KeyN', 78, 1); await b.sleep(2800); s = await st();
  ok('Alt+N con el mouse sobre la gráfica: la pestaña nueva carga y se pinta', s.tab === 2 && s.sym === 'BTCUSDT' && s.n > 500 && s.shown === s.n && /^A /.test(await b.eval(`document.querySelector('.legend span').textContent`)), J(s));
  await b.key('w', 'KeyW', 87, 1); s = await st();
  ok('Alt+W la cierra', s.tabs === 'SOLUSDT 1h,ETHUSDT 1h' && s.tab === 1, J(s));
  ok('en escritorio el "atrás" del teléfono no interviene', s.hist === hist0 && await b.eval(`!history.state`), J([s.hist, hist0]));

  // ---- fecha a futuro ----
  await b.eval(`velas.chart.subscribeCrosshairMove((p) => { window.__ct = p.time; })`);
  const f = await b.eval(`(() => { const r = ${R}, n = velas.data.t.length; return { x: r.left + velas.chart.timeScale().logicalToCoordinate(n + 2), y: r.top + r.height * 0.4, t: velas.data.t[n - 1] + 3 * 3600, last: velas.data.ms[n - 1] }; })()`);
  await b.mouse('mouseMoved', f.x - 3, f.y); await b.mouse('mouseMoved', f.x, f.y); await b.sleep(150);
  ok('el cursor da la fecha tres velas más allá de la última', (await b.eval(`window.__ct`)) === f.t, J([await b.eval(`window.__ct`), f.t]));
  ok('   y la cuenta del futuro es una vela tras otra', (await b.eval(`velas.future(0)`)) === f.last + 36e5 && (await b.eval(`velas.future(9)`)) === f.last + 36e6);

  // ---- dibujo ----
  await b.eval(`document.querySelector('#ivs [data-iv="4h"]').click()`); await b.sleep(2500);
  const A = await pane(0.35, 0.3), B = await pane(0.6, 0.55);
  const put = async (tool, from, to) => { await b.eval(`document.querySelector('#tools [data-tool="${tool}"]').click()`); if (to) await drag(from, to, 2); else await b.click(from, { modifiers: 2 }); };
  await put('line', A, B);
  await put('hline', { x: A.x, y: A.y - 40 });
  await put('rect', { x: A.x + 30, y: A.y + 90 }, { x: B.x - 30, y: B.y + 60 });
  await put('rule', { x: B.x + 40, y: A.y }, { x: B.x + 110, y: A.y + 80 });
  await put('ret', { x: A.x - 120, y: A.y + 30 }, { x: A.x - 60, y: A.y + 150 });
  await put('phy', { x: B.x + 150, y: B.y + 80 }, { x: B.x + 190, y: B.y - 20 });
  await b.eval(`document.querySelector('#tools [data-tool="text"]').click()`); await b.click({ x: A.x - 150, y: B.y + 110 }); await b.sleep(150);
  await b.type('Soporte'); await b.key('Enter', 'Enter', 13);
  let L = await list();
  ok('las siete herramientas ponen su dibujo', L.map((d) => d.k).join() === 'line,hline,rect,rule,ret,phy,text' && L[6].text === 'Soporte' && L[5].shade === true, L.map((d) => d.k).join());
  const g = await b.eval(`(() => { const g = velas.draw.geom(velas.draw.list[4]); return { lv: g.lv.map((q) => q.v).join(), n: g.lv.length }; })()`);
  ok('   el retroceso trae sus niveles', g.lv === '0.236,0.382,0.618,0.786', J(g));
  await b.shot('pc-dibujos');
  const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  await b.click(mid);
  ok('un clic sobre la línea la selecciona', await b.eval(`velas.draw.sel && velas.draw.sel.k === 'line' && !document.getElementById('drawDel').hidden`));
  const p0 = L[0].p1, dt0 = L[0].t2 - L[0].t1;
  await drag(mid, { x: mid.x, y: mid.y + 40 });
  L = await list();
  ok('   y tomándola del trazo se mueve entera', L[0].p1 < p0 && Math.abs((L[0].t2 - L[0].t1) - dt0) < 1, J([p0, L[0].p1]));
  await b.mouse('mousePressed', mid.x, mid.y + 40, { button: 'left', buttons: 1, clickCount: 2 }); await b.mouse('mouseReleased', mid.x, mid.y + 40, { button: 'left', clickCount: 2 }); await b.sleep(200);
  const rows = await b.eval(`document.getElementById('drawCfg').hidden ? 'cerrado' : [...document.querySelectorAll('#drawCfg [data-o]')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.dataset.o).join()`);
  ok('doble clic abre sus opciones: color, grosor y extender', rows === 'color,w,ext', rows);
  await b.eval(`(() => { const f = document.querySelector('#drawCfg [data-for="line hline rect"] [data-o="w"]'); f.value = 4; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await b.key('Escape', 'Escape', 27);
  await put('line', { x: A.x, y: B.y + 120 }, { x: A.x + 60, y: B.y + 150 });
  L = await list();
  ok('   la siguiente línea hereda el grosor', L.length === 8 && L[0].w === 4 && L[7].w === 4, J([L[0].w, L[7] && L[7].w]));
  await b.key('Delete', 'Delete', 46); L = await list();
  ok('Supr borra el dibujo seleccionado', L.length === 7, String(L.length));
  await b.click(tab(1)); await b.sleep(300);
  ok('los dibujos son del símbolo: en otra pestaña no están', (await list()).length === 0 && await b.eval(`velas.draw.sel === null`));
  await b.send('Page.reload'); await b.sleep(4500); s = await st();
  ok('al recargar siguen las pestañas…', s.tabs === 'SOLUSDT 1h,ETHUSDT 4h' && s.tab === 0 && s.n > 500, J(s));
  await b.click(tab(2)); await b.sleep(2800);
  ok('   …y los dibujos', (await list()).length === 7 && await b.eval(`velas.draw.list.every((d) => !!velas.draw.geom(d))`), String((await list()).length));

  // ---- indicadores ----
  await b.click('#cfgBtn');
  const pos = await b.eval(`(() => { const c = document.getElementById('cfg').getBoundingClientRect(), bar = document.getElementById('bar').getBoundingClientRect(); return { top: c.top, barBottom: bar.bottom, bottom: c.bottom, right: c.right, ih: innerHeight, iw: innerWidth, w: c.width }; })()`);
  ok('el panel de indicadores abre bajo la barra, del ancho de siempre', pos.top >= pos.barBottom && pos.top < pos.barBottom + 10 && pos.bottom <= pos.ih && pos.right <= pos.iw && pos.w === 292, J(pos));
  await b.click('#maRows [data-k="ma.0.on"]'); await b.sleep(300);
  ok('   apagar una media la quita', await b.eval(`velas.cfg.ma[0].on === false && [...document.querySelector('.legend').children].find((e) => /^EMA 10 /.test(e.textContent)).hidden`));
  await b.click('#fibPhy [data-k="fib.phy.1.on"]'); await b.sleep(300);
  ok('   y encender un nivel del PHY lo pinta', await b.eval(`velas.cfg.fib.phy[1].on === true && velas.draw.geom(velas.draw.list.find((d) => d.k === 'phy')).lv.length === 3`));
  await b.eval(`document.getElementById('resetBtn').scrollIntoView({ block: 'center' })`); await b.sleep(150); // con «Acerca de», queda bajo el borde del panel
  await b.click('#resetBtn'); await b.sleep(400); s = await st();
  ok('   Restablecer devuelve los ajustes sin tocar pestañas ni dibujos', await b.eval(`velas.cfg.ma[0].on && !velas.cfg.fib.phy[1].on`) && s.tabs === 'SOLUSDT 1h,ETHUSDT 4h' && (await list()).length === 7, J(s));
  await b.key('Escape', 'Escape', 27);
  ok('   Esc lo cierra', await b.eval(`document.getElementById('cfg').hidden`));
  await b.eval(`velas.draw.list.length = 0`);

  // ---- ojo: ocultar el panel de Squeeze y ADX ----
  const ind = () => b.eval(`(() => { const ps = velas.chart.panes(), e = document.getElementById('indBtn').getBoundingClientRect(), L = document.querySelectorAll('.legend'), c = document.getElementById('chart').getBoundingClientRect(), last = ps[ps.length - 1].getHTMLElement().getBoundingClientRect(), v = velas.chart.priceScale('right', 0).getVisibleRange(); return { on: velas.cfg.panel, n: ps.length, h: ps.map((p) => p.getHeight()), leg: L[1].hidden, text: L[1].textContent, vis: velas.series.sqz.options().visible && velas.series.adx.options().visible, eye: [e.left - c.left, e.top - last.top, last.bottom - e.bottom, e.width], title: document.getElementById('indBtn').title, lo: v.from, hi: v.to }; })()`);
  const sep = await b.eval(`(() => { const r = velas.chart.panes()[1].getHTMLElement().getBoundingClientRect(); return { x: r.left + 500, y: r.top - 0.5 }; })()`);
  await drag(sep, { x: sep.x, y: sep.y - 80 });
  const i0 = await ind();
  ok('el ojo está junto a la leyenda de Squeeze y ADX', i0.on && i0.n === 2 && !i0.leg && i0.eye[0] < 10 && i0.eye[1] >= 0 && i0.eye[1] < 8 && i0.title === 'Ocultar Squeeze y ADX', J(i0));
  await b.click('#indBtn'); await b.sleep(300);
  const i1 = await ind();
  ok('   lo oculta: el precio ocupa todo el alto y su escala no cambia', !i1.on && i1.n === 1 && i1.leg && !i1.vis && i1.h[0] > i0.h[0] + i0.h[1] - 3 && near(i1.lo, i0.lo, 1e-6) && near(i1.hi, i0.hi, 1e-6), J([i0, i1]));
  ok('   y el ojo queda abajo a la izquierda', i1.eye[2] >= 0 && i1.eye[2] < 12 && i1.eye[0] < 60 && i1.title === 'Mostrar Squeeze y ADX', J(i1));
  await b.click(tab(1)); await b.sleep(600); await b.click(tab(2)); await b.sleep(600);
  ok('   sigue oculto al cambiar de pestaña', (await ind()).n === 1 && (await st()).n > 500);
  await b.click('#indBtn'); await b.sleep(300);
  const i2 = await ind();
  ok('   otro clic lo devuelve, con el alto que tenía', i2.on && i2.n === 2 && !i2.leg && i2.vis && near(i2.h[1], i0.h[1], 2) && /ADX 14\/14\s*\d/.test(i2.text), J([i0, i2]));
  await b.click(tab(1)); await b.sleep(600); await b.click('#indBtn'); await b.sleep(200); await b.click(tab(2)); await b.sleep(600);
  await b.send('Page.reload'); await b.sleep(4500);
  const i3 = await ind();
  ok('   al recargar sigue oculto', !i3.on && i3.n === 1 && i3.leg && (await st()).n > 500, J(i3));
  await b.eval(`document.getElementById('resetBtn').click()`); await b.sleep(400);
  const i4 = await ind();
  ok('   Restablecer lo devuelve', i4.on && i4.n === 2 && i4.vis && i4.h[1] > 100, J(i4));

  console.log('errores:', J(b.errors()));
  ok('sin errores en consola', b.errors().length === 0, J(b.errors()));
} finally { await b.close(); }
done();
