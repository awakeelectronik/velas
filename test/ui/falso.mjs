// Binance y la bolsa de mentira, para probar sin red y sin esperar al mercado: se inyecta antes de la
// app (launch(…, { preload: falso() })). Los precios salen de una fórmula: la misma vela, siempre igual.
// Dentro de la página queda window.red: rest y ws dicen cómo se portan, y tick() manda una vela.
//   rest: 'ok' | 'falla' (sin red) | 'mudo' (no contesta nunca)    mudos: servidores que no contestan
//   ws:   'ok' | 'cortado' (no abre)      lento: ms que tarda cada respuesta      ahora: fija la hora (ms)
export const precio = (s, ms) => { const m = ms / 6e4; return (/BTC/.test(s) ? 60000 : /ETH/.test(s) ? 3000 : 150) * (1 + 0.1 * Math.sin(m / 9000) + 0.03 * Math.sin(m / 700) + 0.006 * Math.sin(m / 41)); };
export const falso = (opt = {}) => `(() => {
  const N = window.red = Object.assign({ rest: 'ok', ws: 'ok', mudos: [], pedidos: [], socks: [], sinVolumen: false, noHay: [] }, ${JSON.stringify(opt)});
  if (N.ahora) { const t0 = performance.now(), base = N.ahora; Date.now = () => Math.round(base + performance.now() - t0); }
  const U = { m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }, W0 = 4 * 864e5;
  const largo = (iv) => parseInt(iv, 10) * U[iv.slice(-1)];
  N.px = ${precio};
  N.vela = (s, iv, t, hasta) => {
    const L = largo(iv), fin = Math.min(t + L, hasta || t + L), P = [];
    for (let k = 0; k <= 12; k++) P.push(N.px(s, t + (fin - t) * k / 12));
    const f = (x) => x.toFixed(2);
    return [t, f(P[0]), f(Math.max(...P) * 1.001), f(Math.min(...P) * 0.999), f(P[12]), N.sinVolumen ? '0' : f(100 * (1.2 + Math.sin(t / L)) * (fin - t) / L)];
  };
  const json = (body, status = 200) => { // cuerpo: ms que tarda en llegar lo que va tras las cabeceras
    const t = JSON.stringify(body);
    return new Response(N.cuerpo ? new ReadableStream({ start(c) { setTimeout(() => { c.enqueue(new TextEncoder().encode(t)); c.close(); }, N.cuerpo); } }) : t, { status });
  };
  const real = window.fetch;
  window.fetch = (u, o = {}) => {
    u = String(u);
    const url = new URL(u, 'https://x.y/'), q = url.searchParams, esBolsa = !/binance/.test(url.host);
    if (!/klines|ticker|search/.test(url.pathname)) return real(u, o);
    N.pedidos.push(url.host + url.pathname + url.search);
    if (N.rest === 'mudo' || N.mudos.includes(url.host)) return new Promise((_, no) => { if (o.signal) o.signal.addEventListener('abort', () => no(new DOMException('plazo', 'AbortError'))); });
    if (N.rest === 'falla') return Promise.reject(new TypeError('Failed to fetch'));
    if (/ticker/.test(url.pathname)) return Promise.resolve(json([]));
    if (/search/.test(url.pathname)) return Promise.resolve(json({ rows: [] }));
    const s = q.get('symbol'), iv = q.get('interval');
    if (N.noHay.includes(s) || (!esBolsa && !/USDT|BTC/.test(s))) return Promise.resolve(json({ code: -1121 }, 400));
    const L = largo(iv), o0 = iv.endsWith('w') ? W0 : 0, now = Date.now(), lim = +q.get('limit') || 500;
    const abre = (ms) => Math.floor((ms - o0) / L) * L + o0;
    let a, b = q.has('endTime') ? Math.min(abre(+q.get('endTime')), abre(now)) : abre(now);
    if (q.has('startTime')) { a = Math.max(+q.get('startTime'), 0); b = Math.min(b, a + (lim - 1) * L); } else a = b - (lim - 1) * L;
    const rows = [];
    for (let t = a; t <= b; t += L) rows.push(N.vela(s, iv, t, now));
    return new Promise((si) => setTimeout(si, N.lento || 0)).then(() => json(esBolsa ? { rows, meta: { name: s, exchange: 'Prueba', currency: 'USD', open: true, at: now } } : rows));
  };
  window.WebSocket = class {
    constructor(url) {
      this.url = url; this.readyState = 0; N.socks.push(this);
      setTimeout(() => {
        if (this.readyState || N.ws === 'colgado') return; // colgado: ni abre ni falla
        if (N.ws === 'cortado') { this.readyState = 3; if (this.onclose) this.onclose({}); return; }
        this.readyState = 1; if (this.onopen) this.onopen({});
      }, 30);
    }
    close() { this.readyState = 3; }
    send() {}
  };
  // Manda por el último socket una vela con la forma de Binance: { t, o, h, l, c, v } y x = cerrada.
  N.tick = (r, x = false, E = Date.now()) => {
    const s = N.socks[N.socks.length - 1], m = /\\/([a-z0-9]+)@kline_(\\w+)$/.exec(s.url);
    if (s.readyState !== 1 || !s.onmessage) return false;
    s.onmessage({ data: JSON.stringify({ E, k: { s: m[1].toUpperCase(), i: m[2], t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], x } }) });
    return true;
  };
})()`;
// Lo guardado con que arranca la app: se escribe antes de que ella lea, y solo la primera vez. La marca
// va en window.name: tan temprano, al recargar, localStorage a veces dice que no tiene nada.
export const guardado = (cfg) => `if (location.protocol !== 'about:' && window === top && window.name !== 'sembrado') { window.name = 'sembrado'; localStorage.setItem('velas.cfg.v1', ${JSON.stringify(JSON.stringify(cfg))}); }`;
