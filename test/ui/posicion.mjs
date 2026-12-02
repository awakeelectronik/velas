// Posición larga y corta, con el dedo (412x915): se pone con un toque, sus asas mueven objetivo,
// stop y final sin cruzar la entrada, las opciones aceptan precios exactos, y el resultado que
// muestra es el de las velas.   node test/ui/posicion.mjs   (VELAS_URL=… para el sitio)
import { launch, ok, done, J } from './cdp.mjs';

const R = `velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect()`;
const b = await launch(undefined, { port: 9391, phone: { w: 412, h: 915, dpr: 2.625 } });
const pos = () => b.eval(`(() => { const d = velas.draw.list.at(-1); return d && { k: d.k, t1: d.t1, t2: d.t2, p1: d.p1, p2: d.p2, sl: d.sl, acct: d.acct, risk: d.risk, sel: velas.draw.sel === d }; })()`);
const g = () => b.eval(`(() => { const d = velas.draw.list.at(-1), g = velas.draw.geom(d), r = ${R}; return g && { hs: g.hs.map((q) => ({ part: q.part, x: r.left + q.x, y: r.top + q.y })), boxes: g.boxes.map((B) => ({ x: B.x, y: B.y, w: B.w, h: B.h, t: B.lines.join(' | ') })), pw: r.width, ph: r.height, path: !!g.path }; })()`);
const handle = (q, part) => q.hs.find((h) => h.part === part);
try {
  await b.sleep(4500);
  const mid = await b.eval(`(() => { const r = ${R}; return { x: r.left + r.width * 0.45, y: r.top + r.height * 0.5 }; })()`);

  // ---- larga, recién puesta ----
  await b.tap('#tools [data-tool="long"]');
  await b.tap(mid); await b.sleep(200);
  let d = await pos(), q = await g();
  ok('un toque pone una posición larga, seleccionada y con la herramienta suelta', d && d.k === 'long' && d.sel && (await b.eval('velas.draw.tool')) === null, J(d));
  ok('   objetivo arriba de la entrada, stop abajo, a 2:1', d.p2 > d.p1 && d.p1 > d.sl && Math.abs((d.p2 - d.p1) / (d.p1 - d.sl) - 2) < 0.15, J(d));
  ok('   capital y riesgo por defecto', d.acct === 1000 && d.risk === 1, J(d));
  ok('   rótulos de objetivo, stop y centro, dentro del panel', q.boxes.length === 3 && q.boxes.every((B) => B.x >= 0 && B.y >= 0 && B.x + B.w <= q.pw && B.y + B.h <= q.ph), J(q.boxes));
  ok('   el centro dice largo, R/R 2 y cuánto comprar', /^Largo · R\/R 2\.\d\d \| Cant\. /.test(q.boxes[2].t), q.boxes[2].t);
  ok('   el stop pierde justo el 1 % del capital', / · −10\.00$/.test(q.boxes[1].t), q.boxes[1].t);

  // ---- asas ----
  await b.swipe(handle(q, 'tp'), { x: handle(q, 'tp').x, y: handle(q, 'tp').y - 60 }, 10);
  let d2 = await pos();
  ok('arrastrar el asa del objetivo lo sube y no toca entrada ni stop', d2.p2 > d.p2 && d2.p1 === d.p1 && d2.sl === d.sl, J([d, d2]));
  q = await g();
  await b.swipe(handle(q, 'sl'), { x: handle(q, 'sl').x, y: handle(q, 'sl').y - 400 }, 12);
  let d3 = await pos();
  ok('el stop no cruza la entrada aunque se arrastre por encima', d3.sl < d3.p1 && d3.p2 === d2.p2, J(d3));
  q = await g();
  const e0 = handle(q, 'end');
  await b.swipe(e0, { x: e0.x + 40, y: e0.y }, 8);
  const d4 = await pos();
  ok('el asa del final alarga la posición sin mover precios', d4.t2 > d3.t2 && d4.t1 === d3.t1 && d4.p1 === d3.p1, J([d3, d4]));
  await b.eval(`(() => { const d = velas.draw.list.at(-1); d.sl = velas.series.candle.coordinateToPrice(velas.series.candle.priceToCoordinate(d.p1) + 10); velas.chart.applyOptions({}); })()`);
  const d4s = await pos(); q = await g();
  await b.swipe(handle(q, 'p1'), { x: handle(q, 'p1').x, y: handle(q, 'p1').y - 20 }, 8);
  const d4e = await pos();
  ok('con el stop a 10 px, el dedo sobre la entrada mueve la entrada y no el stop', d4e.p1 > d4s.p1 && d4e.sl === d4s.sl, J([d4s, d4e]));

  // ---- opciones ----
  await b.tap('#drawCfgBtn');
  ok('sus opciones muestran entrada, objetivo, stop, capital y riesgo', await b.eval(`['p1','p2','sl','acct','risk'].every((k) => !document.querySelector('#drawCfg [data-o="' + k + '"]').closest('.row').hidden) && document.getElementById('dcTitle').textContent === 'Posición larga'`));
  const setField = (k, v) => b.eval(`(() => { const f = document.querySelector('#drawCfg [data-o="${k}"]'); f.value = ${J(String(v))}; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const e = d4e.p1;
  await setField('p2', +(e * 1.03).toFixed(2)); await setField('sl', +(e * 0.99).toFixed(2));
  await setField('acct', 5000); await setField('risk', 2);
  let d5 = await pos(); q = await g();
  ok('precios exactos desde las opciones', Math.abs(d5.p2 - e * 1.03) < 0.01 && Math.abs(d5.sl - e * 0.99) < 0.01, J(d5));
  ok('   con 5000 y 2 %, el stop pierde 100 y el objetivo gana 300', / · −100\.00$/.test(q.boxes[1].t) && / · \+300\.00$/.test(q.boxes[0].t) && /R\/R 3\.00/.test(q.boxes[2].t), J(q.boxes.map((B) => B.t)));
  await setField('sl', +(e * 1.01).toFixed(2));
  d5 = await pos();
  ok('   un stop por encima de la entrada no se acepta', d5.sl < d5.p1, J(d5));
  ok('   el capital y el riesgo quedan para la siguiente', await b.eval(`velas.cfg.drawDef.long.acct === 5000 && velas.cfg.drawDef.short.risk === 2`));
  await b.tap('#drawCfg .row button');

  // ---- resultado contra las velas ----
  const out = await b.eval(`(() => {
    const D = velas.data, n = D.t.length, i1 = n - 60, e = D.c[i1];
    const tp = Math.max(...D.h.slice(i1 + 1, n - 5)) * 0.999, sl = e - (tp - e) * 3;
    const d = velas.draw.list.at(-1);
    Object.assign(d, { t1: D.ms[i1] / 1000, t2: D.ms[n - 5] / 1000, p1: e, p2: tp, sl });
    let want = 'abierta';
    for (let i = i1 + 1; i <= n - 5; i++) { const a = D.h[i] >= tp, z = D.l[i] <= sl; if (a && z) { want = 'ambos'; break; } if (a) { want = 'objetivo'; break; } if (z) { want = 'stop'; break; } }
    return { want, text: velas.draw.geom(d).boxes[2].lines[2] };
  })()`);
  ok('el resultado es el de las velas después de la entrada', (out.want === 'objetivo' && /^Objetivo alcanzado/.test(out.text)) || (out.want === 'stop' && /^Stop tocado/.test(out.text)) || (out.want === 'ambos' && /misma vela/.test(out.text)), J(out));
  q = await g();
  ok('   y hay una línea de la entrada a la salida', q.path, J(q));

  // ---- corta, y moverla entera ----
  await b.tap(await b.eval(`(() => { const r = ${R}; return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.85 }; })()`)); // suelta la selección
  await b.tap('#tools [data-tool="short"]');
  await b.tap({ x: mid.x, y: mid.y - 120 }); await b.sleep(200);
  const s1 = await pos();
  ok('la corta va al revés: objetivo abajo, stop arriba', s1.k === 'short' && s1.p2 < s1.p1 && s1.sl > s1.p1 && s1.acct === 5000, J(s1));
  q = await g();
  const inside = { x: (handle(q, 'p1').x + handle(q, 'end').x) / 2, y: handle(q, 'p1').y + 8 };
  await b.swipe(inside, { x: inside.x, y: inside.y + 50 }, 8);
  const s2 = await pos();
  ok('seleccionada, tomada por dentro se mueve entera', s2.p1 < s1.p1 && s2.p2 < s1.p2 && s2.sl < s1.sl && s2.t1 === s1.t1, J([s1, s2]));
  await b.shot('posicion');
  const persisted = await b.eval(`JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /velas/i.test(k)))).draws[velas.cfg.symbol].filter((d) => d.k === 'long' || d.k === 'short').length`);
  ok('las dos quedan guardadas', persisted === 2, J(persisted));
  ok('sin errores en la consola', b.errors().length === 0, J(b.errors()));
} finally {
  b.close();
  done();
}
