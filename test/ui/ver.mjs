// Recorrido con capturas en un teléfono emulado, para mirar cómo queda cada pantalla.
// node test/ui/ver.mjs [ancho alto dpr]  → capturas en ~/.cache/velas-ui/shots/ver-<ancho>-*.png
import { launch, J } from './cdp.mjs';
const [w = 360, h = 800, dpr = 2] = process.argv.slice(2).map(Number);
const b = await launch(undefined, { port: 9420, phone: { w, h, dpr } });
const tag = (n) => `ver-${w}-${n}`;
const R = `velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect()`;
try {
  await b.sleep(4500);
  console.log('medidas:', J(await b.eval(`(() => { const q = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }; return { iw: innerWidth, ih: innerHeight, doc: document.documentElement.scrollWidth, tabs: q('#tabs'), bar: q('#bar'), chart: q('#chart'), tools: q('#tools'), hover: matchMedia('(hover: none)').matches, coarse: matchMedia('(pointer: coarse)').matches }; })()`)));
  await b.shot(tag('1-inicio'));
  for (const s of ['ETHUSDT', '$AAPL', 'SOLUSDT', '$GOLD']) { await b.eval(`velas.tabs.open(${J(s)})`); await b.sleep(1800); }
  await b.shot(tag('2-pestanas'));
  await b.tap('#sideBtn'); await b.shot(tag('3-lista'));
  await b.tap(await b.box('#lists .it[data-s="ETHUSDT"]'), 900); await b.shot(tag('4-menu'));
  await b.tap({ x: 20, y: h - 60 }); await b.tap({ x: 20, y: h - 60 });
  if (await b.eval(`!document.getElementById('side').hidden`)) await b.tap('#sideBtn');
  await b.tap('#cfgBtn'); await b.shot(tag('5-indicadores'));
  await b.eval(`document.getElementById('cfg').scrollTop = 9999`); await b.sleep(150); await b.shot(tag('5b-indicadores-fin'));
  await b.tap('#cfgBtn');
  // un PHY y sus opciones
  const P = await b.eval(`(() => { const r = ${R}, D = velas.data, n = D.t.length, ts = velas.chart.timeScale(), y = (p) => r.top + velas.series.candle.priceToCoordinate(p); return { a: { x: r.left + ts.logicalToCoordinate(n - 30), y: y(D.h[n - 30]) }, c: { x: r.left + ts.logicalToCoordinate(n - 8), y: y(D.l[n - 8]) } }; })()`);
  await b.tap('#tools [data-tool="phy"]'); await b.swipe(P.a, P.c); await b.shot(tag('6-phy'));
  await b.tap('#drawCfgBtn'); await b.shot(tag('7-opciones-phy'));
  await b.tap('#drawCfgBtn');
  await b.tap('#tools [data-tool="text"]'); await b.tap({ x: P.a.x - 60, y: P.a.y + 60 }); await b.shot(tag('8-texto'));
  await b.type('Hola'); await b.key('Enter', 'Enter', 13); await b.sleep(200);
  await b.tap('#drawCfgBtn'); await b.shot(tag('9-opciones-texto'));
  await b.tap('#drawCfgBtn');
  await b.tap('#tools [data-tool="rule"]'); await b.swipe({ x: P.a.x - 40, y: P.a.y + 120 }, { x: P.c.x, y: P.c.y + 150 }); await b.shot(tag('10-regla'));
  // apaisado
  await b.metrics(h, w, dpr, true); await b.sleep(700); await b.shot(tag('11-apaisado'));
  await b.tap('#sideBtn'); await b.shot(tag('12-apaisado-lista')); await b.tap('#sideBtn');
  await b.tap('#cfgBtn'); await b.shot(tag('13-apaisado-indicadores'));
  console.log('errores:', J(b.errors()));
} finally { b.close(); }
