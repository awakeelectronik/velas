// Velas: gráfica liviana con medias móviles, Squeeze Momentum y ADX sobre datos públicos de Binance.
(() => {
  'use strict';
  // ---------- Mudanza de velas.andino.trade ----------
  // Hasta diciembre de 2026 las apps de Play y de Microsoft Store abrían velas.andino.trade, y lo
  // guardado (que es de cada dirección) quedó allá. Las de ahora abren aquí con ?tienda= y, la primera
  // vez, pasan por mudanza.html de allá, que las devuelve con lo suyo en #traer=. Lo de allá manda,
  // porque es lo que la app mostraba antes de actualizarse (y esta guarda apenas abre, aunque no se
  // haya tocado nada); lo que hubiera aquí queda en velas.cfg.antes-de-mudanza. #traer= solo se toma
  // si la ida salió de esta misma pestaña (sessionStorage), no de un enlace armado afuera.
  const VIEJA = 'https://velas.andino.trade/mudanza.html';
  try {
    if (location.hash.startsWith('#traer=') && sessionStorage.getItem('velas.mudanza.ida')) {
      sessionStorage.removeItem('velas.mudanza.ida');
      const raw = decodeURIComponent(location.hash.slice(7));
      let ok = false; try { const o = JSON.parse(raw); ok = !!o && typeof o === 'object'; } catch { /* vacío o ilegible: no se trae */ }
      if (ok) {
        const antes = localStorage.getItem('velas.cfg.v1');
        if (antes && antes !== raw) localStorage.setItem('velas.cfg.antes-de-mudanza', antes);
        localStorage.setItem('velas.cfg.v1', raw);
      }
      localStorage.setItem('velas.mudanza', new Date().toISOString());
      history.replaceState(null, '', location.pathname + location.search);
    } else if (location.hostname === 'velas.micapi.com' && navigator.onLine && !localStorage.getItem('velas.mudanza')
      && (/[?&]tienda=/.test(location.search) || document.referrer.startsWith('android-app://com.micapi.velas'))) {
      sessionStorage.setItem('velas.mudanza.ida', '1');
      if (/^#s=/.test(location.hash)) sessionStorage.setItem('velas.enlace', location.hash); // abrió un enlace compartido: se retoma al volver
      location.replace(VIEJA);
      return;
    }
  } catch { /* sin almacenamiento: no hay nada que traer ni dónde guardarlo */ }

  // Textos en el idioma de quien mira (i18n.js); sin él, en español.
  const I18N = window.I18N || { lang: 'es', t: (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s), orig: (s) => s, set: () => {} };
  const tr = I18N.t, EN = I18N.lang === 'en';
  const LWC = LightweightCharts;
  const $ = (id) => document.getElementById(id);

  // ---------- Constantes ----------
  // Temporalidades: un número y una unidad (m minuto, h hora, d día, w semana, M mes, y año), como
  // las de Binance. Las que la fuente no da se arman sumando velas de una que sí (ver "Agregar").
  const BASE_IVS = ['1m', '5m', '15m', '1h', '4h', '1d', '1w', '1M', '1y'];
  const UNIT_MS = { m: 6e4, h: 36e5, d: 864e5, w: 6048e5, M: 2629746e3, y: 31556952e3 }; // mes y año: promedio
  const UNIT_TXT = { m: 'm', h: 'h', d: 'D', w: EN ? 'W' : 'S', M: 'M', y: EN ? 'Y' : 'A' }; // S semana, A año; en inglés W y Y
  const IV_RE = /^([1-9]\d{0,2})([mhdwMy])$/;
  const ivOk = (iv) => typeof iv === 'string' && IV_RE.test(iv);
  const ivN = (iv) => +iv.slice(0, -1), ivU = (iv) => iv.slice(-1);
  const ivMs = (iv) => ivN(iv) * UNIT_MS[ivU(iv)];
  const ivLabel = (iv) => ivN(iv) + UNIT_TXT[ivU(iv)];
  const byLen = (a, b) => ivMs(a) - ivMs(b);
  // Lo que se escribe a mano → temporalidad, o null. "45" = 45 minutos; m minuto y M mes, como en
  // TradingView; también min, h, d, s (semana), mes y a (año), y en inglés w, mo e y. Se reduce: 120m es 2h y 12M es 1A.
  function parseIv(text) {
    const m = /^\s*(\d{1,4})\s*([a-zA-Z]*)\s*$/.exec(text || '');
    if (!m || !+m[1]) return null;
    const w = m[2], u = !w || w === 'm' || /^min/i.test(w) ? 'm' : w === 'M' || /^m(es|o)/i.test(w) ? 'M'
      : /^h/i.test(w) ? 'h' : /^d/i.test(w) ? 'd' : /^[sw]/i.test(w) ? 'w' : /^[ay]/i.test(w) ? 'y' : null;
    if (!u) return null;
    let n = +m[1], k = u;
    for (const [a, f, b] of [['m', 60, 'h'], ['h', 24, 'd'], ['d', 7, 'w'], ['M', 12, 'y']]) if (k === a && n % f === 0) { n /= f; k = b; }
    return n <= 999 ? n + k : null;
  }
  // Inicio (ms, UTC) del periodo de esa temporalidad que contiene ms. Semanas desde el lunes.
  const W0 = 4 * 864e5; // lunes 5 de enero de 1970
  function bucketOf(iv, ms) {
    const n = ivN(iv), u = ivU(iv);
    if (u === 'M') { const d = new Date(ms), i = d.getUTCFullYear() * 12 + d.getUTCMonth(), b = i - i % n; return Date.UTC(Math.floor(b / 12), b % 12, 1); }
    if (u === 'y') { const y = new Date(ms).getUTCFullYear(); return Date.UTC(y - y % n, 0, 1); }
    const L = ivMs(iv), o = u === 'w' ? W0 : 0;
    return Math.floor((ms - o) / L) * L + o;
  }
  function addIv(iv, ms, k) { // inicio del periodo k lugares después (o antes) del que abre en ms
    const n = ivN(iv), u = ivU(iv), d = new Date(ms);
    if (u === 'M') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k * n, 1);
    if (u === 'y') return Date.UTC(d.getUTCFullYear() + k * n, 0, 1);
    return ms + k * ivMs(iv);
  }
  function countIv(iv, from, to) { // cuántos periodos enteros van de from (un inicio) a to; negativo si to es antes
    const u = ivU(iv);
    if (u !== 'M' && u !== 'y') return Math.floor((to - from) / ivMs(iv));
    const mi = (ms) => { const d = new Date(ms); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
    return Math.floor((mi(to) - mi(from)) / (ivN(iv) * (u === 'y' ? 12 : 1)));
  }
  // Tres fuentes con la misma forma de datos; el símbolo dice cuál. "$AAPL" es la bolsa (Yahoo
  // Finance a través del servidor propio; no hay stream, se refresca consultando), "AAPLUSDT.P" un
  // contrato perpetuo de Binance Futuros (como en TradingView) y lo demás, Binance al contado.
  let API = location.protocol === 'file:' ? 'https://velas.andino.trade/api' : 'api';
  try { API = localStorage.getItem('velas.api') || API; } catch { /* sin almacenamiento */ }
  // El dueño marca su aparato abriendo la app con ?yo=1 (?yo=0 lo desmarca): sus pedidos al servidor llevan yo=1 y
  // /visitantes no los cuenta como usuarios. No sale de este aparato ni se manda a nadie más.
  let YO = '';
  try {
    const q = new URLSearchParams(location.search).get('yo');
    if (q === '1') localStorage.setItem('velas.yo', '1');
    if (q === '0') localStorage.removeItem('velas.yo');
    if (localStorage.getItem('velas.yo')) YO = '&yo=1';
  } catch { /* sin almacenamiento */ }

  // ---------- Conteo de uso, sin identificador ----------
  // Una vez al día, el aparato le dice al servidor si es la primera vez que abre Velas ("nueva") o cuántas semanas
  // hace de esa primera vez ("vuelve", semana 1, 2…). Nada distingue a un aparato de otro: la fecha se queda aquí
  // (velas.uso = { d: primer día, u: último día avisado }) y el servidor solo ve la semana (52 = un año o más). El día
  // es el de Colombia en todas partes, el mismo con que se cuenta: así cada aparato suma uno por día, ni más ni menos.
  // Solo desde el sitio publicado. Lo que dice la política: privacidad.html.
  const USO = 'velas.uso';
  const diaCO = () => new Date(Date.now() - 18e6).toISOString().slice(0, 10);
  const usoLeer = () => { try { const o = JSON.parse(localStorage.getItem(USO)); return o && typeof o.u === 'string' ? o : null; } catch { return null; } };
  function usoAvisar() {
    const uso = usoLeer(), hoy = diaCO();
    if (!uso || uso.u === hoy || document.visibilityState !== 'visible' || !navigator.onLine) return;
    const guardar = (u) => { try { localStorage.setItem(USO, JSON.stringify({ d: uso.d, u })); } catch { /* lleno */ } };
    const semana = uso.d ? Math.min(52, Math.max(1, Math.floor((Date.parse(hoy) - Date.parse(uso.d)) / 6048e5) + 1)) : 0;
    guardar(hoy); // antes de avisar: dos pestañas a la vez no cuentan dos
    fetch(`api/uso?v=${uso.u ? 'vuelve' + (semana ? '&semana=' + semana : '') : 'nueva'}${YO}`, { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error(r.status); })
      .catch(() => guardar(uso.u)); // no llegó: se intenta otra vez más tarde
  }
  if (location.hostname === 'velas.micapi.com') {
    try {
      if (!usoLeer()) { // quien ya usaba Velas antes de que esto existiera no es nuevo: la fecha, la de la mudanza si la hay
        const ya = !!localStorage.getItem('velas.cfg.v1'), mud = (localStorage.getItem('velas.mudanza') || '').slice(0, 10);
        localStorage.setItem(USO, JSON.stringify({ d: ya ? mud || null : diaCO(), u: ya ? 'antes' : '' }));
      }
      usoAvisar();
      document.addEventListener('visibilitychange', usoAvisar);
      window.addEventListener('online', usoAvisar);
      setInterval(usoAvisar, 6e5); // la app que queda abierta de un día para otro
    } catch { /* sin almacenamiento no se cuenta */ }
  }
  const MARKETS = {
    spot: {
      rest: ['https://data-api.binance.vision', 'https://api.binance.com'], path: '/api/v3/klines',
      ws: ['wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'],
    },
    perp: { rest: ['https://fapi.binance.com'], path: '/fapi/v1/klines', ws: ['wss://fstream.binance.com/market'] },
    bolsa: { rest: [API], path: '/klines', ws: null },
  };
  // Lo que cada fuente da tal cual. 3d no sirve de base: Binance no la alinea como las demás.
  MARKETS.spot.ivs = MARKETS.perp.ivs = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M'];
  MARKETS.bolsa.ivs = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'];
  const marketOf = (id) => (id[0] === '$' ? MARKETS.bolsa : id.endsWith('.P') ? MARKETS.perp : MARKETS.spot);
  const rawOf = (id) => (id[0] === '$' ? id.slice(1) : id.replace(/\.P$/, ''));
  const PAGE = 1000;      // velas por petición
  const MAX_BARS = 5000;  // techo de historia en memoria
  const MAX_TABS = 20;    // techo de pestañas abiertas
  const QUOTES = ['USDT', 'USDC', 'FDUSD', 'TUSD', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY', 'BRL', 'DAI'];

  const COL = {
    up: '#26a69a', down: '#ef5350', volUp: 'rgba(38,166,154,.28)', volDown: 'rgba(239,83,80,.28)',
    sqz: ['#00e676', '#1f8a4c', '#ff1744', '#9c2b3a'],         // sube+, cae+, cae−, sube−
    state: { '1': '#ffb300', '0': '#5c6675', '-1': '#4aa3ff' }, // compresión, liberado, sin compresión
    adx: '#e6e9ee', diPlus: '#26a69a', diMinus: '#ef5350', level: '#7d8796',
    rsi: '#b18cff', macd: '#4aa3ff', signal: '#ff9800',
  };
  // Colores de subida y bajada. Verde y rojo, para quien tiene daltonismo, se distinguen casi solo por
  // el tono; azul y naranja se separan igual de bien con cualquier vista. applyLook los pasa a COL.
  const LOOKS = {
    std: { up: COL.up, down: COL.down, sqz: COL.sqz, macd: COL.macd, signal: COL.signal },
    cvd: { up: '#56b4e9', down: '#e8702a', sqz: ['#56b4e9', '#2f78ad', '#e8702a', '#a8551f'], macd: '#e6e9ee', signal: '#ffd54f' }, // las líneas del MACD, aparte de sus barras
  };
  const STATE_TXT = { '1': 'en compresión', '0': 'liberado', '-1': 'sin compresión' };

  const DEFAULTS = {
    symbol: 'BTCUSDT', interval: '4h',
    ma: [
      { on: true, type: 'EMA', len: 10, color: '#f5c542' },
      { on: true, type: 'EMA', len: 55, color: '#4aa3ff' },
      { on: true, type: 'EMA', len: 200, color: '#e05cff' },
    ],
    sqz: { bbLen: 20, bbMult: 2, kcLen: 20, kcMult: 1.5, useTR: true, lazyBear: true },
    adx: { len: 14, smooth: 14, mode: 'wilder', level: 23, di: false },
    panel: true, // el panel de abajo, que se oculta con su ojo
    osc: 'sqz',  // lo que muestra: sqz (Squeeze y ADX), rsi o macd
    rsi: { len: 14, hi: 70, lo: 30 }, macd: { fast: 12, slow: 26, sig: 9 },
    look: 'std', hollow: false, // colores (LOOKS) y velas huecas cuando suben
    count: true, // cuánto falta para que cierre la vela, bajo el precio
    volume: true, log: false, side: !matchMedia('(max-width: 760px)').matches, // en el teléfono la lista arranca cerrada
    fib: { // niveles de las dos herramientas de Fibonacci
      ret: [
        { on: false, v: 0, color: '#787b86' }, { on: true, v: 0.236, color: '#f23645' },
        { on: true, v: 0.382, color: '#ff9800' }, { on: false, v: 0.5, color: '#4caf50' },
        { on: true, v: 0.618, color: '#089981' }, { on: true, v: 0.786, color: '#00bcd4' },
        { on: false, v: 1, color: '#787b86' }, { on: false, v: 1.618, color: '#2962ff' },
      ],
      phy: [{ on: true, v: 1.618, color: '#2962ff' }, { on: false, v: 3.618, color: '#9c27b0' }, { on: true, v: 1.272, color: '#ff9800' }],
    },
    drawDef: { // opciones con que nace cada dibujo: las últimas que se le pusieron a uno de su clase
      line: { color: '#4aa3ff', w: 2, ext: false }, hline: { color: '#4aa3ff', w: 1, lab: true },
      rect: { color: '#4aa3ff', w: 1, fill: true, ext: false }, text: { color: '#c9d1dc', size: 13 }, rule: {},
      ret: { lab: true, guide: true, ext: false }, phy: { lab: true, guide: true, shade: true, ext: false },
      long: { acct: 1000, risk: 1 }, short: { acct: 1000, risk: 1 }, // capital y % de él que se arriesga hasta el stop
    },
  };
  // Lista de seguimiento inicial: secciones con sus símbolos. El usuario la reorganiza a su gusto.
  const SEED = [
    ['Índices', ['$SPY', '$SPX']],
    ['Acciones', ['$GOOGL', '$LMND', '$SHOP', '$TSLA', '$AAPL', '$NFLX']],
    ['Materias primas', ['$GOLD', '$USOIL']],
    ['Cripto', ['ETHUSDT', 'LTCUSDT', 'BTCUSDT', 'SOLUSDT', 'ONDOUSDT']],
  ];

  // ---------- Configuración persistente ----------
  const STORE = 'velas.cfg.v1';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function merge(base, over) {
    if (Array.isArray(base)) return Array.isArray(over) ? base.map((b, i) => merge(b, over[i])) : base; // las medias conservan su forma
    if (base && typeof base === 'object') {
      const out = {};
      for (const k of Object.keys(base)) out[k] = merge(base[k], over ? over[k] : undefined);
      return out;
    }
    return typeof over === typeof base ? over : base;
  }
  const SYM_RE = /^(\$[A-Z0-9^][A-Z0-9^=.-]{0,19}|[A-Z0-9]{2,30}(\.P)?)$/;
  function cleanLists(raw) { // la lista guardada, sin basura ni repetidos
    const seen = new Set();
    return raw.filter((l) => l && typeof l.name === 'string').map((l) => ({
      name: l.name.trim().slice(0, 40) || tr('Lista'), open: l.open !== false,
      items: (Array.isArray(l.items) ? l.items : []).filter((x) => typeof x === 'string' && SYM_RE.test(x) && !seen.has(x) && seen.add(x)),
    }));
  }
  function seedLists(oldFavs) { // primera vez: la lista inicial más los favoritos que ya hubiera
    const lists = SEED.map(([name, items]) => ({ name: tr(name), open: true, items: [...items] }));
    const have = new Set(lists.flatMap((l) => l.items));
    for (const x of oldFavs) if (typeof x === 'string' && SYM_RE.test(x) && !have.has(x)) lists[x.endsWith('.P') || x[0] === '$' ? 1 : 3].items.push(x);
    return lists;
  }
  // Un dibujo guardado: su clase (k), dos puntos (hora real en segundos y precio; en los de un solo
  // punto, hline y text, los dos son el mismo) y sus opciones, que son las de DEFAULTS.drawDef más
  // ivs = las temporalidades en que se ve (si falta, en todas). ext = sigue hasta el borde derecho;
  // lab = etiquetas de nivel (Fibonacci) o el precio (línea horizontal); guide = la línea entre los
  // dos puntos; shade = sombreado entre los niveles (PHY); w = grosor; fill = relleno; size = tamaño
  // de letra; text = lo escrito. Posición larga o corta (long, short): p1 = entrada, p2 = objetivo,
  // sl = stop, t1 y t2 = dónde empieza y termina; acct = capital y risk = % de él que se pierde en el stop.
  const ONE_POINT = { hline: true, text: true };
  const POS = { long: true, short: true };
  function cleanDraw(d) {
    const def = d && Object.hasOwn(DEFAULTS.drawDef, d.k) && DEFAULTS.drawDef[d.k];
    if (!def || ![d.t1, d.p1, d.t2, d.p2].every(Number.isFinite)) return null;
    const o = { k: d.k, t1: d.t1, p1: d.p1, t2: d.t2, p2: d.p2 };
    const ivs = Array.isArray(d.ivs) ? [...new Set(d.ivs.filter(ivOk))].slice(0, 40) : [];
    if (ivs.length) o.ivs = ivs;
    for (const key of Object.keys(def)) {
      const v = d[key];
      o[key] = key === 'color' ? (/^#[0-9a-f]{6}$/i.test(v) ? v : def.color)
        : key === 'w' ? (v >= 1 && v <= 6 ? Math.round(v) : def.w)
        : key === 'size' ? (v >= 8 && v <= 48 ? Math.round(v) : def.size)
        : key === 'acct' ? (v >= 1 && v <= 1e12 ? v : def.acct)
        : key === 'risk' ? (v >= 0.01 && v <= 100 ? v : def.risk)
        : typeof v === 'boolean' ? v : def[key];
    }
    if (POS[d.k]) {
      if (!Number.isFinite(d.sl)) return null;
      o.sl = d.sl;
    }
    if (d.k === 'text') {
      o.text = typeof d.text === 'string' ? d.text.trim().slice(0, 120) : '';
      if (!o.text) return null;
    }
    return o;
  }
  // Lo guardado (o traído de otro aparato, o de otra ventana) → una configuración completa y sana: lo
  // que falte o no tenga sentido queda como de fábrica. Los rangos son los de los campos del panel.
  const isColor = (v) => /^#[0-9a-f]{6}$/i.test(v);
  function cleanCfg(raw) {
    const c = merge(clone(DEFAULTS), raw), F0 = DEFAULTS;
    const num = (o, k, def, lo, hi, int) => { o[k] = o[k] >= lo && o[k] <= hi ? (int ? Math.round(o[k]) : o[k]) : def[k]; };
    const one = (o, k, def, list) => { if (!list.includes(o[k])) o[k] = def[k]; };
    c.ma.forEach((m, i) => { num(m, 'len', F0.ma[i], 1, 500, true); one(m, 'type', F0.ma[i], ['EMA', 'SMA']); if (!isColor(m.color)) m.color = F0.ma[i].color; });
    for (const k of ['bbLen', 'kcLen']) num(c.sqz, k, F0.sqz, 2, 500, true);
    for (const k of ['bbMult', 'kcMult']) num(c.sqz, k, F0.sqz, 0.1, 10);
    num(c.adx, 'len', F0.adx, 2, 500, true); num(c.adx, 'smooth', F0.adx, 1, 500, true); num(c.adx, 'level', F0.adx, 0, 100, true);
    one(c.adx, 'mode', F0.adx, ['wilder', 'sma']);
    one(c, 'osc', F0, ['sqz', 'rsi', 'macd']); one(c, 'look', F0, Object.keys(LOOKS));
    num(c.rsi, 'len', F0.rsi, 2, 500, true); num(c.rsi, 'hi', F0.rsi, 0, 100, true); num(c.rsi, 'lo', F0.rsi, 0, 100, true);
    for (const k of ['fast', 'slow', 'sig']) num(c.macd, k, F0.macd, 1, 500, true);
    for (const k of ['ret', 'phy']) c.fib[k].forEach((L, i) => { num(L, 'v', F0.fib[k][i], -10, 50); if (!isColor(L.color)) L.color = F0.fib[k][i].color; });
    for (const k of Object.keys(c.drawDef)) { // las opciones pasan por el mismo filtro que las de un dibujo
      const d = cleanDraw({ ...c.drawDef[k], k, t1: 0, p1: 1, t2: 1, p2: 1, sl: 1, text: 'x' });
      for (const o of Object.keys(c.drawDef[k])) c.drawDef[k][o] = d[o];
    }
    c.lists = Array.isArray(raw.lists) ? cleanLists(raw.lists) : seedLists(Array.isArray(raw.favs) ? raw.favs : []);
    if (Array.isArray(raw.lists) && !(raw.v >= 2)) toBolsa(c.lists);
    c.v = 3; // 3: lo guardó una versión que junta los cambios de varias ventanas (ver adopt)
    c.names = {}; // nombres que da la bolsa (Apple Inc.), para la lista
    if (raw.names && typeof raw.names === 'object') {
      for (const k of Object.keys(raw.names)) if (SYM_RE.test(k) && typeof raw.names[k] === 'string') c.names[k] = raw.names[k].slice(0, 60);
    }
    c.draws = {}; // dibujos por símbolo
    if (raw.draws && typeof raw.draws === 'object') {
      for (const s of Object.keys(raw.draws)) {
        if (!SYM_RE.test(s) || !Array.isArray(raw.draws[s])) continue;
        const ok = raw.draws[s].map(cleanDraw).filter(Boolean);
        if (ok.length) c.draws[s] = ok;
      }
    }
    if (typeof c.symbol !== 'string' || !SYM_RE.test(c.symbol)) c.symbol = DEFAULTS.symbol;
    if (!ivOk(c.interval)) c.interval = DEFAULTS.interval;
    // Temporalidades propias que se guardaron en la barra, junto a las de siempre.
    c.ivs = (Array.isArray(raw.ivs) ? raw.ivs : []).filter((iv) => ivOk(iv) && !BASE_IVS.includes(iv))
      .filter((iv, i, a) => a.indexOf(iv) === i).slice(0, 12);
    // Pestañas: cada una, su símbolo y su temporalidad. symbol e interval son los de la que se ve
    // (cfg.tab); antes de que hubiera pestañas eran la única gráfica, y de ahí sale la primera.
    c.tabs = (Array.isArray(raw.tabs) ? raw.tabs : []).filter((t) => t && typeof t.s === 'string' && SYM_RE.test(t.s) && ivOk(t.iv))
      .slice(0, MAX_TABS).map((t) => ({ s: t.s, iv: t.iv }));
    if (!c.tabs.length) c.tabs.push({ s: c.symbol, iv: c.interval });
    c.tab = Number.isInteger(raw.tab) && raw.tab >= 0 && raw.tab < c.tabs.length ? raw.tab : 0;
    c.symbol = c.tabs[c.tab].s; c.interval = c.tabs[c.tab].iv;
    return c;
  }
  const readKey = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const writeKey = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }; // false: sin almacenamiento o lleno
  const parseCfg = (text) => { try { const o = JSON.parse(text); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; } };
  // Una vez al día, al abrir, queda una copia de lo guardado (LAST). Si un día no se puede leer, lo
  // ilegible se aparta en BROKEN antes de que el primer guardado lo pise, y se abre esa copia.
  const LAST = 'velas.cfg.ayer', BROKEN = 'velas.cfg.roto';
  let news = ''; // lo que haya que decir de esto al abrir
  function loadCfg() {
    const text = readKey(STORE), copy = parseCfg(readKey(LAST));
    let raw = parseCfg(text);
    if (raw) {
      const day = new Date().toDateString();
      if (!copy || copy.day !== day) writeKey(LAST, `{"day":${JSON.stringify(day)},"cfg":${text}}`);
    } else if (text) {
      writeKey(BROKEN, text);
      raw = copy && copy.cfg && typeof copy.cfg === 'object' ? copy.cfg : null;
      news = raw ? 'Lo guardado no se pudo leer: se abrió la última copia.' : 'Lo guardado no se pudo leer: se abrió como nueva.';
    }
    return cleanCfg(raw || {});
  }
  // La primera lista se sembró con perpetuos de Binance porque aún no había bolsa: pasan a la bolsa,
  // junto con los dos símbolos de la lista original que Binance no tenía.
  const V1_PERPS = {
    'SPYUSDT.P': ['$SPY', '$SPX'], 'GOOGLUSDT.P': ['$GOOGL', '$LMND'], 'SHOPUSDT.P': ['$SHOP'], 'TSLAUSDT.P': ['$TSLA'],
    'AAPLUSDT.P': ['$AAPL'], 'NFLXUSDT.P': ['$NFLX'], 'XAUUSDT.P': ['$GOLD'], 'CLUSDT.P': ['$USOIL'],
  };
  function toBolsa(lists) {
    const have = new Set(lists.flatMap((l) => l.items));
    for (const l of lists) l.items = l.items.flatMap((x) => (V1_PERPS[x] || [x]).filter((y) => y === x || !have.has(y)));
  }
  const firstTime = readKey(STORE) === null;
  let cfg = loadCfg();

  // ---- Enlace compartido ----
  // …/app/#s=ETHUSDT&iv=1h abre ese símbolo en esa temporalidad. Va tras el # para que no llegue al
  // servidor. No pisa nada de quien lo abre: si ya tiene esa gráfica se va a su pestaña y si no, abre
  // una; solo a quien entra por primera vez le toma el lugar de la pestaña inicial.
  function takeLink() { // → { s, iv } o null; el enlace se quita de la dirección, que recargar no lo repita
    let h = location.hash;
    try {
      if (/^#s=/.test(h)) history.replaceState(history.state, '', location.pathname + location.search);
      else { h = sessionStorage.getItem('velas.enlace') || ''; sessionStorage.removeItem('velas.enlace'); }
    } catch { /* sin almacenamiento */ }
    const q = new URLSearchParams(h.slice(1)), s = (q.get('s') || '').toUpperCase(), iv = q.get('iv');
    if (!/^#s=/.test(h) || !SYM_RE.test(s)) return null;
    return { s, iv: ivOk(iv) && planOf(s, iv) ? iv : cfg.interval };
  }
  const tabOf = (l) => cfg.tabs.findIndex((t) => t.s === l.s && t.iv === l.iv);
  let linked = takeLink(); // → { t: la pestaña que abrió un enlace, back: a cuál volver si su símbolo no existe }
  if (linked) {
    const l = linked, back = cfg.tab;
    linked = null;
    if (firstTime) cfg.tabs = [{ s: l.s, iv: l.iv }];
    else if (tabOf(l) >= 0) cfg.tab = tabOf(l);
    else if (cfg.tabs.length < MAX_TABS) cfg.tab = cfg.tabs.push({ s: l.s, iv: l.iv }) - 1;
    else news = 'full';
    if (cfg.tab !== back || firstTime) linked = { t: cfg.tabs[cfg.tab], back };
    cfg.symbol = cfg.tabs[cfg.tab].s; cfg.interval = cfg.tabs[cfg.tab].iv;
  }
  // Se llama apenas empieza a cargar lo del enlace; ok === false es que ese símbolo no existe (load ya lo
  // dijo) o que entretanto se pidió otra cosa: entonces manda lo que se pidió.
  const checkLink = (l, seq = loadSeq) => (ok) => {
    if (ok !== false || !l || seq !== loadSeq || D.ms.length || cfg.tabs[cfg.tab] !== l.t) return;
    if (cfg.tabs.length > 1) { cfg.tabs.splice(cfg.tab, 1); cfg.tab = Math.min(l.back, cfg.tabs.length - 1); } else l.t.s = DEFAULTS.symbol;
    enter();
  };
  addEventListener('hashchange', () => { // un enlace pegado con la app ya abierta
    const l = takeLink();
    if (!l) return;
    if (tabOf(l) >= 0) { showTab(tabOf(l)); return; }
    const back = cfg.tab, going = openTab(l.s, l.iv);
    if (going) going.then(checkLink({ t: cfg.tabs[cfg.tab], back }));
  });

  // ---- Guardar ----
  // Puede haber varias ventanas abiertas y todas guardan en el mismo sitio. stored es lo último que esta
  // ventana supo que había en el almacenamiento: lo que allá es distinto lo cambió otra. Al guardar se
  // juntan los dos cambios (adopt) en vez de pisar lo de la otra. base es cfg como quedó tras el último
  // cambio de aquí: con ella se ve qué cambió, para deshacer. Son distintas si no se pudo escribir.
  const VIEW = ['symbol', 'interval', 'tabs', 'tab', 'side']; // qué se está viendo: es de cada ventana
  const S = JSON.stringify;
  let base = clone(cfg), stored = clone(cfg), storedText = readKey(STORE), frozen = false, warned = false;
  const drawKey = (d) => S(Object.keys(d).sort().map((k) => [k, d[k]])); // el mismo dibujo, con sus opciones en cualquier orden
  const sameDraws = (a, b) => a.length === b.length && a.every((d, i) => drawKey(d) === drawKey(b[i]));
  function mergeDraws(from, mine, to) { // a lo mío, lo que cambió de from a to: sale lo que quitó y entra lo que puso
    const F0 = new Set(from.map(drawKey)), T = new Set(to.map(drawKey)), M = new Set(mine.map(drawKey));
    return [...mine.filter((d) => T.has(drawKey(d)) || !F0.has(drawKey(d))), ...to.filter((d) => !F0.has(drawKey(d)) && !M.has(drawKey(d)))];
  }
  function setDraws(s, list) { if (list.length) cfg.draws[s] = list; else delete cfg.draws[s]; }
  // Las listas como estaban en to, con lo que entretanto cambió de from a mine: sale lo que se quitó y entra lo que se puso.
  function mergeLists(from, mine, to) {
    const F0 = new Set(from.flatMap((l) => l.items)), M = new Set(mine.flatMap((l) => l.items)), named = (ls, n) => ls.find((l) => l.name === n);
    for (const l of to) l.items = l.items.filter((x) => M.has(x) || !F0.has(x));
    const T = new Set(to.flatMap((l) => l.items));
    for (const l of mine) {
      const add = l.items.filter((x) => !F0.has(x) && !T.has(x)), at = named(to, l.name);
      if (at) at.items.push(...add); else if (add.length || !named(from, l.name)) to.push({ ...l, items: add });
    }
    return to.filter((l) => l.items.length || named(mine, l.name) || !named(from, l.name)); // una sección que se borró entretanto no vuelve vacía
  }
  // Trae a cfg lo que guardó otra ventana → si cambió algo. Lo mismo se le hace a base, que lo de otra
  // ventana no es un paso que se deshaga aquí. Si la otra tiene abierta una versión anterior a la 3
  // (los días de una actualización), pisa lo ajeno sin querer: de ella solo se toma lo que agrega.
  let stale = false, older = false; // stale: falta repintar lo que se trajo; older: hay que volver a escribir lo de aquí
  function adopt(text) {
    const raw = parseCfg(text);
    storedText = text;
    if (!raw) return false;
    const t = cleanCfg(raw), old = !(raw.v >= 3);
    let changed = false;
    for (const k of Object.keys(cfg)) {
      if (VIEW.includes(k) || k === 'v' || (old && !(k in raw))) continue;
      if (k === 'names') cfg.names = { ...t.names, ...cfg.names };
      else if (k === 'draws') {
        for (const s of new Set([...Object.keys(t.draws), ...Object.keys(stored.draws)])) {
          const was = stored.draws[s] || [], now = old ? mergeDraws([], was, t.draws[s] || []) : t.draws[s] || [];
          if (sameDraws(was, now)) continue;
          const mine = mergeDraws(was, base.draws[s] || [], now);
          setDraws(s, mergeDraws(was, cfg.draws[s] || [], now));
          if (mine.length) base.draws[s] = clone(mine); else delete base.draws[s];
          changed = true;
        }
      } else if (S(t[k]) !== S(stored[k]) && S(cfg[k]) === S(stored[k])) { cfg[k] = t[k]; base[k] = clone(t[k]); changed = true; }
    }
    if (old) older = true; else stored = clone(t);
    if (changed && sel && !drawsOf(cfg.symbol).includes(sel)) sel = hov = cfgFor = null;
    return changed;
  }
  // quiet: no lo pidió quien la usa (abrir un símbolo guarda la pestaña). all: el paso de deshacer
  // lleva también los interruptores (volumen, logarítmica…), que por separado no cuentan como paso.
  function save(quiet, all) {
    if (frozen) return;
    const text = readKey(STORE);
    if (text !== storedText && text !== null && adopt(text)) { stale = true; clearTimeout(lateTimer); lateTimer = setTimeout(late, 0); }
    record(all);
    const out = S(cfg);
    // Lleno: el catálogo de símbolos se suelta, que se vuelve a bajar.
    if (writeKey(STORE, out) || (dropKey(CAT) && writeKey(STORE, out))) { storedText = out; stored = JSON.parse(out); older = false; }
    else if (!quiet && !warned) { warned = true; toast(tr('No se pudo guardar en este aparato: lo que cambies se pierde al cerrar.')); }
    base = JSON.parse(out);
  }
  function dropKey(k) { try { localStorage.removeItem(k); return true; } catch { return false; } }
  // Otra ventana guardó: se trae enseguida, salvo que aquí haya algo a medio hacer.
  let lateTimer = 0;
  function late() {
    clearTimeout(lateTimer);
    const ae = document.activeElement;
    if (grab || draft || editing || drag || (ae && ae.classList.contains('inl'))) { lateTimer = setTimeout(late, 400); return; }
    const text = readKey(STORE);
    if (frozen) return;
    if (text !== null && text !== storedText && adopt(text)) stale = true;
    if (older) save(true);
    if (stale) { stale = false; applyCfg(); }
  }
  addEventListener('pageshow', (e) => { if (e.persisted) late(); }); // volvió de la memoria del navegador
  addEventListener('storage', (e) => {
    if (e.key !== STORE || frozen) return;
    if (e.newValue === null) { frozen = true; location.reload(); } else late(); // borrado todo desde otra ventana: esta no lo vuelve a escribir
  });
  // Pide al navegador que no borre lo guardado cuando limpie por falta de espacio. Se hace al guardar
  // algo que valga la pena; no en Firefox, que lo pregunta con un aviso.
  let kept = false;
  function keep() {
    if (kept || !navigator.storage || !navigator.storage.persist || /Firefox/.test(navigator.userAgent)) return;
    kept = true;
    navigator.storage.persisted().then((y) => y || navigator.storage.persist()).catch(() => { /* no lo permite: queda como siempre */ });
  }

  // ---- Deshacer ----
  // Todo cambio pasa por save(): ahí se compara con lo último guardado y, si cambió algo de STEPS,
  // queda un paso { before, after }. Van en memoria, hasta 50. Lo que se escribe seguido (un precio
  // en las opciones) es un solo paso.
  const STEPS = ['draws', 'lists', 'ma', 'osc', 'sqz', 'adx', 'rsi', 'macd', 'fib', 'ivs', 'look', 'hollow'], TOGGLES = ['panel', 'volume', 'log', 'count', 'drawDef'];
  const undos = [], redos = [];
  let undoing = false;
  const print = (k, v) => S(k === 'lists' ? v.map((l) => [l.name, l.items]) : v); // plegar una sección no es un cambio
  const changedKeys = (all) => (all ? [...STEPS, ...TOGGLES] : STEPS).filter((k) => print(k, cfg[k]) !== print(k, base[k]));
  function record(all) {
    if (undoing) return;
    const syms = [...new Set([...Object.keys(cfg.draws), ...Object.keys(base.draws)])].filter((s) => !sameDraws(cfg.draws[s] || [], base.draws[s] || []));
    const keys = changedKeys(all).filter((k) => k !== 'draws' || syms.length);
    if (!keys.length) return;
    const take = (o) => Object.fromEntries(keys.map((k) => [k, clone(k === 'draws' ? Object.fromEntries(syms.map((s) => [s, o.draws[s] || []])) : o[k])]));
    const id = S([keys, syms]), last = undos[undos.length - 1], now = Date.now();
    // Se escribe en un campo: las mismas opciones, otra vez y enseguida. Poner o quitar algo es un paso cada vez.
    const typed = last && last.id === id && now - last.at < 700 && !keys.includes('lists') && syms.every((s) => drawsOf(s).length === last.after.draws[s].length);
    if (typed) { last.after = take(cfg); last.at = now; }
    else { undos.push({ id, at: now, before: take(base), after: take(cfg) }); if (undos.length > 50) undos.shift(); }
    redos.length = 0;
    if (toastAct === undoBtn) hideToast(); // el «Deshacer» a la vista era de otro paso
  }
  function undoBtn() { if (tool) arm(null); undo(); } // el botón del aviso: deshace aunque haya una herramienta armada
  function undo(redo) {
    if (tool || editing) { arm(null); return; } // a medio dibujar: se suelta la herramienta
    const e = (redo === true ? redos : undos).pop();
    if (!e) { toast(tr(redo === true ? 'No hay nada que rehacer.' : 'No hay nada que deshacer.'), null, null, true); return; }
    const [de, a] = redo === true ? [e.before, e.after] : [e.after, e.before];
    for (const k of Object.keys(a)) {
      if (k !== 'draws') { cfg[k] = k === 'lists' ? mergeLists(de.lists, cfg.lists, clone(a.lists)) : clone(a[k]); continue; }
      for (const s of Object.keys(a.draws)) { // si entretanto otra ventana cambió ese símbolo, lo suyo se queda
        const now = drawsOf(s);
        setDraws(s, sameDraws(now, de.draws[s]) ? clone(a.draws[s]) : mergeDraws(de.draws[s], now, clone(a.draws[s])));
      }
    }
    e.at = 0; (redo === true ? undos : redos).push(e);
    sel = hov = cfgFor = grab = press = null;
    undoing = true; try { save(); } finally { undoing = false; }
    applyCfg();
    const far = a.draws && !a.draws[cfg.symbol] && Object.keys(a.draws)[0];
    if (far) toast(tr(redo === true ? 'Rehecho en {sym}.' : 'Deshecho en {sym}.', { sym: label(far) }), null, null, true); else hideToast();
  }

  // ---------- Estado ----------
  const D = { ms: [], t: [], o: [], h: [], l: [], c: [], v: [] }; // velas (ms = apertura en ms; t = tiempo de la gráfica)
  let I = { ma: [], sqz: null, adx: null };                        // indicadores calculados
  let precision = 2, sqzPrecision = 2;
  let loadSeq = 0;        // orden de las cargas pedidas: solo la última se aplica
  let gen = 0;            // cambia al mostrar otro símbolo/temporalidad; invalida historia y rellenos en vuelo
  let moreBusy = null, noMore = false, moreAfter = 0; // moreBusy: testigo de la carga de historia en curso
  let legendIdx = -1, hoverTime = null;
  let meta = null;        // lo que la bolsa cuenta del símbolo: nombre, plaza, si está abierta y hora del último negocio

  // ---------- Gráfica ----------
  const el = $('chart');
  const chart = LWC.createChart(el, {
    autoSize: true,
    layout: {
      background: { color: '#0d1117' }, textColor: '#8b95a5', fontSize: 11,
      panes: { separatorColor: '#222a36', separatorHoverColor: 'rgba(120,140,170,.25)', enableResize: true },
    },
    grid: { vertLines: { color: '#151b24' }, horzLines: { color: '#151b24' } },
    crosshair: {
      mode: LWC.CrosshairMode.Normal,
      vertLine: { color: '#4b5565', labelBackgroundColor: '#2a3340' },
      horzLine: { color: '#4b5565', labelBackgroundColor: '#2a3340' },
    },
    rightPriceScale: { borderColor: '#222a36' },
    // Las velas vacías del futuro (ver "El futuro") ya ocupan su lugar en el eje: que una vela nueva caiga en una de ellas también corre la vista.
    timeScale: { borderColor: '#222a36', timeVisible: true, secondsVisible: false, rightOffset: 6, allowShiftVisibleRangeOnWhitespaceReplacement: true },
    localization: { locale: EN ? 'en-US' : 'es' },
  });

  const quiet = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
  const candleS = chart.addSeries(LWC.CandlestickSeries, {
    upColor: COL.up, downColor: COL.down, borderVisible: false, wickUpColor: COL.up, wickDownColor: COL.down,
  }, 0);
  const volS = chart.addSeries(LWC.HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, ...quiet }, 0);
  const volMaS = chart.addSeries(LWC.LineSeries, { priceScaleId: 'vol', color: 'rgba(139,149,165,.7)', lineWidth: 1, ...quiet }, 0); // su media de 20 velas
  chart.priceScale('vol', 0).applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
  const maS = cfg.ma.map((m, i) => chart.addSeries(LWC.LineSeries, { color: m.color, lineWidth: i === 2 ? 2 : 1, ...quiet }, 0));

  // Squeeze y ADX comparten panel, uno encima del otro. El eje derecho es del ADX (su número
  // importa); el histograma va en una escala propia sin eje y ocupa el mismo alto.
  const IND_MARGINS = { top: 0.16, bottom: 0.06 };
  const sqzS = chart.addSeries(LWC.HistogramSeries, { priceScaleId: 'sqz', ...quiet }, 1);
  const zeroS = chart.addSeries(LWC.LineSeries, { priceScaleId: 'sqz', lineWidth: 3, ...quiet }, 1);

  const adxS = chart.addSeries(LWC.LineSeries, { color: COL.adx, lineWidth: 2, priceLineVisible: false, crosshairMarkerVisible: false }, 1);
  const diPS = chart.addSeries(LWC.LineSeries, { color: COL.diPlus, lineWidth: 1, ...quiet }, 1);
  const diMS = chart.addSeries(LWC.LineSeries, { color: COL.diMinus, lineWidth: 1, ...quiet }, 1);
  const levelLine = adxS.createPriceLine({ price: cfg.adx.level, color: COL.level, lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: false });
  chart.priceScale('sqz', 1).applyOptions({ scaleMargins: IND_MARGINS });
  chart.priceScale('right', 1).applyOptions({ scaleMargins: IND_MARGINS });
  // En lugar de esos dos, el panel puede mostrar el RSI (de 0 a 100, con sus dos niveles) o el MACD.
  const line1 = { lineWidth: 2, priceLineVisible: false, crosshairMarkerVisible: false };
  const rsiS = chart.addSeries(LWC.LineSeries, { color: COL.rsi, ...line1, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }, 1);
  const rsiLines = [cfg.rsi.hi, cfg.rsi.lo].map((price) => rsiS.createPriceLine({ price, color: COL.level, lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: false }));
  const macdH = chart.addSeries(LWC.HistogramSeries, { ...quiet }, 1);
  const macdL = chart.addSeries(LWC.LineSeries, { color: COL.macd, ...line1 }, 1);
  const macdS = chart.addSeries(LWC.LineSeries, { color: COL.signal, lineWidth: 1, ...quiet }, 1);
  const futS = chart.addSeries(LWC.LineSeries, { ...quiet, autoscaleInfoProvider: () => null }, 0); // solo horas, sin valores: el futuro
  const SERIES = [candleS, volS, volMaS, ...maS, sqzS, zeroS, adxS, diPS, diMS, rsiS, macdH, macdL, macdS, futS];

  let panes = chart.panes();
  const STRETCH = [3, 1.3]; // alto relativo de precio y de Squeeze + ADX
  let stretch = STRETCH;    // el que tiene (el separador se arrastra); se conserva mientras el panel está oculto
  const BAR_PX = 8, RIGHT_GAP = 6;
  const layPanes = () => panes.forEach((p, i) => p.setStretchFactor(stretch[i]));
  layPanes();

  // Muestra u oculta el panel de abajo, según cfg.panel, con las series de lo que muestra (cfg.osc). La librería no oculta paneles, pero
  // retira el que se queda sin series: ocultas, las suyas esperan en el de precio, donde no se pintan
  // ni cuentan para la escala. El panel que vuelve es nuevo: hay que darle otra vez alto y márgenes.
  const OSC_S = { sqz: [sqzS, zeroS, adxS, diPS, diMS], rsi: [rsiS], macd: [macdH, macdL, macdS] }, IND_S = Object.values(OSC_S).flat();
  const OSC = { sqz: 'Squeeze y ADX', rsi: 'RSI', macd: 'MACD' };
  let oscShown = cfg.osc;
  function syncPanel() {
    const on = cfg.panel;
    if (oscShown !== cfg.osc) { oscShown = cfg.osc; if (panes.length > 1) chart.priceScale('right', 1).setAutoScale(true); } // una escala movida a mano era del otro indicador
    for (const s of IND_S) s.applyOptions({ visible: on && OSC_S[cfg.osc].includes(s) && (cfg.adx.di || (s !== diPS && s !== diMS)) });
    if (on === panes.length > 1) return;
    if (!on) stretch = panes.map((p) => p.getStretchFactor());
    for (const s of IND_S) s.moveToPane(on ? 1 : 0);
    panes = chart.panes();
    if (!on) return;
    for (const id of ['sqz', 'right']) chart.priceScale(id, 1).applyOptions({ scaleMargins: IND_MARGINS });
    layPanes();
  }

  // Vuelve la vista al estado inicial: escalas de precio en automático y las últimas velas a la
  // derecha con el zoom por defecto. Con `layout`, además restaura el alto de los paneles.
  function resetView(layout) {
    if (layout) { stretch = STRETCH; layPanes(); }
    panes.forEach((_, i) => chart.priceScale('right', i).setAutoScale(true));
    const n = D.t.length;
    if (!n) return;
    const bars = Math.max(60, Math.round((chart.paneSize(0).width || 1360) / BAR_PX));
    chart.timeScale().setVisibleLogicalRange({ from: n + RIGHT_GAP - bars, to: n + RIGHT_GAP });
  }

  // Botón » : vuelve a la última vela sin tocar el zoom. Sale cuando esa vela no se ve.
  const lastBtn = $('lastBtn');
  function syncLast(r) {
    const off = !!r && D.t.length > 0 && r.to < D.t.length - 1;
    if (lastBtn.hidden === off) lastBtn.hidden = !off;
    lastColor(r);
    if (off) lastBtn.style.right = `${chart.priceScale('right', 0).width() + 8}px`;
  }
  function goLast() {
    const n = D.t.length, r = chart.timeScale().getVisibleLogicalRange();
    if (!n || !r) return;
    const w = r.to - r.from, to = n + Math.min(RIGHT_GAP, w * 0.1);
    chart.priceScale('right', 0).setAutoScale(true); // con la escala movida a mano, podría quedar fuera de la vista
    chart.timeScale().setVisibleLogicalRange({ from: to - w, to });
  }
  lastBtn.addEventListener('click', goLast);

  // ---------- Leyendas (una por panel) ----------
  function mk(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  const LG = [0, 1].map(() => el.appendChild(mk('div', 'legend')));
  const lg = {
    title: LG[0].appendChild(mk('b')),
    ohlc: LG[0].appendChild(mk('span')),
    chg: LG[0].appendChild(mk('span')),
    vol: LG[0].appendChild(mk('span')),
    ma: cfg.ma.map(() => LG[0].appendChild(mk('span'))),
    sqzName: LG[1].appendChild(mk('span')),
    sqzVal: LG[1].appendChild(mk('span')),
    sqzState: LG[1].appendChild(mk('span')),
    adxName: LG[1].appendChild(mk('span')),
    adxVal: LG[1].appendChild(mk('span', 'v')),
    di: LG[1].appendChild(mk('span')),
    osc: [0, 1, 2, 3].map(() => LG[1].appendChild(mk('span'))), // RSI o MACD: nombre y valores
  };
  LG[1].classList.add('ind');
  const eye = $('indBtn'); // el ojo: junto a la leyenda del panel de abajo o, si está oculto, abajo de la gráfica
  function placeLegends() {
    const base = el.getBoundingClientRect().top;
    panes.forEach((p, i) => {
      const pe = p.getHTMLElement();
      if (!pe) return;
      const r = pe.getBoundingClientRect();
      LG[i].style.top = (r.top - base + 6) + 'px';
      if (!i) lastBtn.style.top = (r.bottom - base - 44) + 'px';
      if (i === panes.length - 1) eye.style.top = (i ? r.top - base + 2 : r.bottom - base - eye.offsetHeight - 6) + 'px';
    });
  }
  // Las herramientas de dibujo van debajo de la leyenda del precio: en el teléfono, con números largos,
  // ocupa cuatro o cinco renglones. Solo bajan (hasta cambiar de gráfica), para que no brinquen al
  // pasar el cursor de una vela a otra.
  let toolsDrop = 0;
  function placeTools() {
    const t = $('tools'), end = LG[0].offsetTop + LG[0].offsetHeight + 4 - (t.offsetTop - toolsDrop);
    if (end > toolsDrop) t.style.marginTop = `${toolsDrop = end}px`;
    // Si llegan hasta el ojo (pantalla baja o apaisada, o con ⚙ y ✕ a la vista), él y su leyenda van al lado.
    const hit = t.offsetTop + t.offsetHeight > eye.offsetTop;
    $('work').style.setProperty('--eye', `${hit ? t.offsetLeft + t.offsetWidth + 6 : 5}px`);
  }
  const ro = new ResizeObserver(() => { placeLegends(); placeTools(); });
  ro.observe(el); ro.observe(LG[0]);
  { const pe = panes[0].getHTMLElement(); if (pe) ro.observe(pe); } // si el de abajo se mueve, aparece o se va, este cambia de alto
  el.addEventListener('pointerup', () => requestAnimationFrame(placeLegends));

  const fmt = (x, p) => (x === x && x !== undefined ? x.toLocaleString('en-US', { minimumFractionDigits: p, maximumFractionDigits: p }) : '—');

  const compact = (x) => { const [k, u] = x >= 1e9 ? [1e9, 'B'] : x >= 1e6 ? [1e6, 'M'] : x >= 1e3 ? [1e3, 'K'] : [1, '']; const v = x / k; return (v >= 100 || (k === 1 && v % 1 === 0) ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + u; }; // 1.23K, 45.6M

  function drawLegend(i) {
    legendIdx = i;
    const n = D.t.length;
    if (!n || i < 0 || i >= n) return;
    const c = D.c[i], prev = i > 0 ? D.c[i - 1] : D.o[i];
    const pct = ((c - prev) / prev) * 100;
    lg.title.textContent = `${label(cfg.symbol)}${meta && meta.exchange ? ' · ' + meta.exchange : ''} · ${ivLabel(cfg.interval)}`;
    lg.ohlc.textContent = tr('A {o}  Máx {h}  Mín {l}  C {c}', { o: fmt(D.o[i], precision), h: fmt(D.h[i], precision), l: fmt(D.l[i], precision), c: fmt(c, precision) });
    lg.ohlc.className = c >= D.o[i] ? 'up' : 'down';
    lg.chg.textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
    lg.chg.className = pct >= 0 ? 'up' : 'down';
    // El volumen y cuántas veces es el promedio de las 20 velas anteriores. La vela en curso va a
    // medias, así que de ella solo se dice el volumen.
    const vol = D.v[i], avg = i > 0 && I.volMa ? I.volMa[i - 1] : NaN, going = i === n - 1 && Date.now() < addIv(cfg.interval, D.ms[i], 1);
    lg.vol.hidden = !cfg.volume || !(vol > 0);
    lg.vol.textContent = `Vol ${compact(vol)}${!going && avg > 0 ? ` ×${fmt(vol / avg, 1)}` : ''}`;
    cfg.ma.forEach((m, k) => {
      lg.ma[k].hidden = !m.on;
      if (!m.on) return;
      lg.ma[k].textContent = `${m.type} ${m.len}  ${fmt(I.ma[k] ? I.ma[k][i] : NaN, precision)}`;
      lg.ma[k].style.color = m.color;
    });

    const osc = cfg.osc;
    for (const e of [lg.sqzName, lg.sqzVal, lg.sqzState, lg.adxName, lg.adxVal]) e.hidden = osc !== 'sqz';
    lg.di.hidden = osc !== 'sqz' || !cfg.adx.di;
    lg.osc.forEach((e, k) => { e.hidden = osc === 'sqz' || (osc === 'rsi' && k > 1); });
    const trend = (a, k) => (a[k] === a[k] && a[k - 1] === a[k - 1] ? (a[k] >= a[k - 1] ? ' ▲' : ' ▼') : '');
    if (osc === 'rsi') {
      lg.osc[0].textContent = `RSI ${cfg.rsi.len}`;
      lg.osc[1].textContent = fmt(I.rsi.val[i], 2) + trend(I.rsi.val, i); lg.osc[1].style.color = COL.rsi;
      return;
    }
    if (osc === 'macd') {
      const m = I.macd;
      lg.osc[0].textContent = `MACD ${cfg.macd.fast}/${cfg.macd.slow}/${cfg.macd.sig}`;
      [[m.line, COL.macd], [m.signal, COL.signal], [m.hist, m.hist[i] === m.hist[i] ? COL.sqz[Ind.squeezePhase(m.hist, i)] : '']].forEach(([a, col], k) => { lg.osc[k + 1].textContent = fmt(a[i], sqzPrecision); lg.osc[k + 1].style.color = col; });
      return;
    }

    const s = cfg.sqz, v = I.sqz.val[i];
    lg.sqzName.textContent = `Squeeze Momentum ${s.bbLen}/${s.bbMult}/${s.kcLen}/${s.kcMult}`;
    lg.sqzVal.textContent = fmt(v, sqzPrecision);
    lg.sqzVal.style.color = v === v ? COL.sqz[Ind.squeezePhase(I.sqz.val, i)] : '';
    const st = I.sqz.state[i];
    lg.sqzState.textContent = STATE_TXT[st] ? `● ${tr(STATE_TXT[st])}` : '';
    lg.sqzState.style.color = COL.state[st] || '';

    const a = I.adx.adx[i];
    lg.adxName.textContent = cfg.adx.mode === 'sma' ? `ADX and DI ${cfg.adx.len}` : `ADX ${cfg.adx.len}/${cfg.adx.smooth}`;
    lg.adxVal.textContent = fmt(a, 2) + trend(I.adx.adx, i);
    lg.di.textContent = `+DI ${fmt(I.adx.plus[i], 2)}  −DI ${fmt(I.adx.minus[i], 2)}`;
  }

  function indexOfTime(time) {
    let lo = 0, hi = D.t.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (D.t[mid] === time) return mid;
      if (D.t[mid] < time) lo = mid + 1; else hi = mid - 1;
    }
    return -1;
  }
  function legendTarget() { // vela bajo el cursor o, si no hay, la última
    const j = hoverTime === null ? -1 : indexOfTime(hoverTime);
    return j >= 0 ? j : D.t.length - 1;
  }
  let swapping = false; // se están cambiando las velas: los indicadores aún son de las anteriores
  chart.subscribeCrosshairMove((p) => {
    hoverTime = p && p.time !== undefined ? p.time : null;
    if (swapping) return; // la librería avisa del cursor en mitad del cambio; la leyenda se pinta al terminar
    const i = legendTarget();
    if (i !== legendIdx) drawLegend(i);
  });

  // ---------- Cálculo y pintado ----------
  const adxOpt = () => ({ len: cfg.adx.len, smooth: cfg.adx.smooth, mode: cfg.adx.mode });
  const indKey = () => JSON.stringify([gen, D.ms.length, D.ms[0], cfg.ma, cfg.osc, cfg.sqz, cfg.adx, cfg.rsi, cfg.macd, cfg.volume]); // con qué se calculó I
  function compute() {
    I.ma = cfg.ma.map((m) => (m.on ? (m.type === 'SMA' ? Ind.sma : Ind.ema)(D.c, m.len) : null));
    I.volMa = cfg.volume ? Ind.sma(D.v, 20) : null;
    const on = cfg.osc; // del panel de abajo, solo lo que muestra
    I.sqz = on === 'sqz' ? Ind.squeeze(D.h, D.l, D.c, cfg.sqz) : null;
    I.adx = on === 'sqz' ? Ind.adx(D.h, D.l, D.c, adxOpt()) : null;
    I.rsi = on === 'rsi' ? Ind.rsi(D.c, cfg.rsi.len) : null;
    I.macd = on === 'macd' ? Ind.macd(D.c, cfg.macd) : null;
    I.key = indKey();
  }
  // Un tick solo mueve la última vela: se rehace esa posición y no toda la historia (en un teléfono
  // de gama media recalcular 5000 velas cada 1–2 s se come cuadros). Mismo resultado, bit a bit.
  function computeTail() {
    const ok = I.key === indKey()
      && cfg.ma.every((m, k) => !m.on || (m.type === 'SMA' ? Ind.smaLast : Ind.emaLast)(D.c, m.len, I.ma[k]))
      && (!cfg.volume || Ind.smaLast(D.v, 20, I.volMa))
      && (cfg.osc !== 'sqz' || (Ind.squeezeLast(D.h, D.l, D.c, cfg.sqz, I.sqz) && Ind.adxLast(D.h, D.l, D.c, adxOpt(), I.adx)))
      && (cfg.osc !== 'rsi' || Ind.rsiLast(D.c, cfg.rsi.len, I.rsi))
      && (cfg.osc !== 'macd' || Ind.macdLast(D.c, cfg.macd, I.macd));
    if (!ok) compute();
  }
  const P = { // un punto de cada serie para la vela i (null = sin valor todavía)
    candle: (i) => ({ time: D.t[i], open: D.o[i], high: D.h[i], low: D.l[i], close: D.c[i] }),
    vol: (i) => ({ time: D.t[i], value: D.v[i], color: D.c[i] >= D.o[i] ? COL.volUp : COL.volDown }),
    line: (arr) => (i) => (arr && arr[i] === arr[i] ? { time: D.t[i], value: arr[i] } : null),
    sqz: (i) => (I.sqz.val[i] === I.sqz.val[i] ? { time: D.t[i], value: I.sqz.val[i], color: COL.sqz[Ind.squeezePhase(I.sqz.val, i)] } : null),
    zero: (i) => (I.sqz.state[i] > -2 ? { time: D.t[i], value: 0, color: COL.state[I.sqz.state[i]] } : null),
    volMa: (i) => (I.volMa && I.volMa[i] > 0 ? { time: D.t[i], value: I.volMa[i] } : null),
    hist: (i) => (I.macd.hist[i] === I.macd.hist[i] ? { time: D.t[i], value: I.macd.hist[i], color: COL.sqz[Ind.squeezePhase(I.macd.hist, i)] } : null),
  };
  // [serie, generador de puntos]. Las del panel de abajo que no se ven quedan vacías: con las horas de
  // otro símbolo adentro, aun ocultas, correrían el eje.
  function plan() {
    const none = () => null, on = cfg.osc;
    return [
      [candleS, P.candle], [volS, P.vol], [volMaS, P.volMa],
      ...maS.map((s, k) => [s, P.line(I.ma[k])]),
      ...(on === 'sqz' ? [[sqzS, P.sqz], [zeroS, P.zero], [adxS, P.line(I.adx.adx)], [diPS, P.line(I.adx.plus)], [diMS, P.line(I.adx.minus)]] : OSC_S.sqz.map((s) => [s, none])),
      [rsiS, on === 'rsi' ? P.line(I.rsi.val) : none],
      ...(on === 'macd' ? [[macdH, P.hist], [macdL, P.line(I.macd.line)], [macdS, P.line(I.macd.signal)]] : OSC_S.macd.map((s) => [s, none])),
    ];
  }
  function renderAll() {
    const n = D.t.length;
    if (!n) return;
    compute();
    fitSqzPrecision();
    for (const [s, f] of plan()) {
      const pts = [];
      for (let i = 0; i < n; i++) { const p = f(i); if (p) pts.push(p); }
      s.setData(pts);
    }
    setFuture();
    afterRender();
  }
  function renderTail() { // solo cambió la última vela
    const i = D.t.length - 1;
    if (i < 0) return;
    computeTail();
    for (const [s, f] of plan()) { const p = f(i); if (p) s.update(p); }
    afterRender();
  }
  const label = (id) => (id[0] === '$' ? id.slice(1) : id);
  function setTitle() { document.title = `${D.c.length ? fmt(D.c[D.c.length - 1], precision) + ' ' : ''}${label(cfg.symbol)} · Velas`; }
  function afterRender() { drawLegend(legendTarget()); setTitle(); lastColor(); }
  // Con velas huecas, la etiqueta del precio saldría sin color: se le da el de su vela, que es la
  // última que se ve (r: el rango a la vista).
  let lastCol = '';
  function lastColor(r) {
    r = r || chart.timeScale().getVisibleLogicalRange();
    const n = Math.min(D.c.length - 1, r ? Math.floor(r.to) : Infinity), col = cfg.hollow && n >= 0 ? (D.c[n] >= D.o[n] ? COL.up : COL.down) : '';
    if (col !== lastCol) candleS.applyOptions({ priceLineColor: lastCol = col });
  }

  // Los ticks llegan cada 1–2 s; se agrupan y, con la pestaña oculta, solo se actualiza el título.
  let flushTimer = 0, pendingFull = false;
  function schedule(full) {
    pendingFull = pendingFull || full;
    if (!flushTimer) flushTimer = setTimeout(flush, 200);
  }
  function flush() {
    flushTimer = 0;
    if (document.hidden) { pendingFull = true; setTitle(); return; }
    if (pendingFull) renderAll(); else renderTail();
    pendingFull = false;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (pendingFull) flush();
    if (D.ms.length && !marketOf(cfg.symbol).ws) armPoll(0); // la bolsa deja de consultarse con la pestaña oculta
  });

  // ---------- Datos: REST ----------
  // Todo pedido lleva plazo: con una red que se traga los paquetes, sin él se quedaba en «cargando»
  // sin probar el otro servidor, y la bolsa dejaba de actualizarse diciendo «en vivo». ms es para que
  // empiece a contestar; el cuerpo tiene 30 s más, que en una red muy lenta 1000 velas tardan. Si se
  // corta a la mitad es una falla de ese servidor.
  async function ask4(url, ms) { // → { status, ok, body } (body = el JSON, si contestó bien)
    const ctl = new AbortController();
    let timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 30000);
      return { status: r.status, ok: r.ok, body: r.ok ? await r.json() : null };
    } finally { clearTimeout(timer); }
  }
  const WAIT = 8000, WAIT_API = 26000; // la API propia puede estar esperando a Yahoo: nginx le da 25 s
  async function fetchKlines(symbol, interval, extra, ms) {
    const m = marketOf(symbol);
    let lastErr;
    for (const host of m.rest) {
      let res;
      try {
        res = await ask4(`${host}${m.path}?symbol=${encodeURIComponent(rawOf(symbol))}&interval=${interval}&limit=${PAGE}${extra || ''}${host === API ? YO : ''}`, ms || (host === API ? WAIT_API : WAIT));
      } catch (e) { lastErr = e; continue; }
      if (res.status === 400) { const e = new Error('símbolo'); e.badSymbol = true; throw e; }
      if (!res.ok) { lastErr = new Error('HTTP ' + res.status); continue; }
      const j = res.body;
      if (Array.isArray(j)) return j;
      j.rows.meta = j.meta; // la bolsa responde { rows, meta }
      return j.rows;
    }
    throw lastErr || new Error('sin red');
  }
  // ---------- Agregar ----------
  // Una temporalidad que la fuente no da (45m, 2D, 1A…) sale de la más larga que sí da y la divide:
  // se piden esas velas y se suman por periodo. Se limita a 900 velas por periodo, para que la vela
  // en curso quepa en una sola petición.
  function planOf(symbol, iv) { // → { base, agg } o null si no se puede armar
    const have = marketOf(symbol).ivs;
    if (have.includes(iv)) return { base: iv, agg: false };
    const u = ivU(iv), cal = u === 'M' || u === 'y';
    const fits = (b) => {
      if (b === '3d') return false;
      if (ivU(b) === 'M') return cal; // 1M arma meses y años
      if (u === 'w' && ivU(b) === 'd' && ivN(b) !== 1) return false;
      return cal ? ivMs(b) <= 864e5 : ivMs(iv) % ivMs(b) === 0;
    };
    const base = have.filter(fits).sort(byLen).pop();
    return base && ivMs(iv) / ivMs(base) <= 900 ? { base, agg: true } : null;
  }
  function aggregate(base, iv) { // velas de la base → velas de iv; .tail = las de la base en la última
    const out = [];
    let cur = null, tail = [];
    for (const r of base) {
      const b = bucketOf(iv, r[0]);
      if (!cur || b !== cur[0]) { cur = [b, r[1], r[2], r[3], r[4], +r[5]]; out.push(cur); tail = []; }
      else { if (+r[2] > +cur[2]) cur[2] = r[2]; if (+r[3] < +cur[3]) cur[3] = r[3]; cur[4] = r[4]; cur[5] += +r[5]; }
      tail.push(r);
    }
    for (const r of out) r[5] = String(r[5]);
    out.tail = tail;
    return out;
  }
  // Las velas de iv con la forma de fetchKlines. .full = la fuente llenó la página (hay más);
  // .tail = velas de la base dentro de la última (solo al agregar).
  async function fetchBars(symbol, iv, extra, ms) {
    const p = planOf(symbol, iv);
    if (!p) { const e = new Error('temporalidad'); e.badIv = true; throw e; }
    const base = await fetchKlines(symbol, p.base, extra, ms);
    const full = base.length >= PAGE;
    if (!p.agg) { base.full = full; return base; }
    const rows = aggregate(base, iv);
    if (full && rows.length > 1) rows.shift(); // la más vieja quedó a medias
    rows.meta = base.meta; rows.full = full;
    return rows;
  }
  let aggTail = []; // velas de la base dentro de la última vela agregada, para el stream
  let sealed = false; // el stream ya dio el cierre definitivo de la última vela (de la base, si se agrega)
  // La librería pinta en UTC, así que a cada vela de menos de un día se le da la hora que marcaba el
  // reloj de aquí en ese momento: donde hay horario de verano, el desfase no es el mismo todo el año.
  // Al atrasarse el reloj una hora se repite; como los tiempos tienen que ir en aumento, esas velas
  // van a un segundo una de otra hasta que el reloj las alcanza. prev = el tiempo de la anterior.
  function wall(ms, prev) {
    const t = ms / 1000 - (ivMs(cfg.interval) < 864e5 ? new Date(ms).getTimezoneOffset() * 60 : 0);
    return prev === undefined || t > prev ? t : prev + 1;
  }
  function push(row) {
    D.ms.push(row[0]); D.t.push(wall(row[0], D.t[D.t.length - 1]));
    D.o.push(+row[1]); D.h.push(+row[2]); D.l.push(+row[3]); D.c.push(+row[4]); D.v.push(+row[5]);
  }
  function setRows(rows) {
    for (const k in D) D[k].length = 0;
    for (const r of rows) push(r);
  }
  function detectPrecision(rows) {
    let p = 0;
    for (let i = Math.max(0, rows.length - 300); i < rows.length; i++) {
      for (let f = 1; f <= 4; f++) {
        const s = rows[i][f], dot = s.indexOf('.');
        if (dot < 0) continue;
        let e = s.length;
        while (e > dot + 1 && s[e - 1] === '0') e--;
        if (s[e - 1] !== '0') p = Math.max(p, e - dot - 1);
      }
    }
    return Math.min(Math.max(p, 2), 8);
  }
  function applyPrecision() {
    const pf = { type: 'price', precision, minMove: +(10 ** -precision).toFixed(precision) };
    candleS.applyOptions({ priceFormat: pf });
    maS.forEach((s) => s.applyOptions({ priceFormat: pf }));
  }
  function fitSqzPrecision() { // tres cifras significativas del momentum (o del MACD) reciente, nunca menos que el precio
    const v = cfg.osc === 'sqz' ? I.sqz.val : cfg.osc === 'macd' ? I.macd.line : null;
    if (!v) return;
    let m = 0;
    for (let i = Math.max(0, v.length - 300); i < v.length; i++) if (Math.abs(v[i]) > m) m = Math.abs(v[i]);
    const p = Math.min(10, Math.max(precision, m > 0 ? 2 - Math.floor(Math.log10(m)) : 0));
    if (p === sqzPrecision) return;
    sqzPrecision = p;
    const pf = { type: 'price', precision: p, minMove: +(10 ** -p).toFixed(p) };
    for (const s of [sqzS, zeroS, macdH, macdL, macdS]) s.applyOptions({ priceFormat: pf });
  }

  // → true si quedó en pantalla; false si el símbolo no existe (o llegó tarde); null si falló la red.
  // Con `probe` (se está tanteando un símbolo escrito) un fallo de red no avisa ni reintenta.
  async function load(symbol, interval, probe) {
    const my = ++loadSeq;
    setStatus('wait', tr('cargando'));
    let rows;
    try { rows = await fetchBars(symbol, interval); }
    catch (e) {
      if (my !== loadSeq) return false;
      if (e.badIv) { liveStatus(); toast(tr('{iv} no se puede armar para {sym}.', { iv: ivLabel(interval), sym: label(symbol) })); return false; }
      if (e.badSymbol || probe) { liveStatus(); if (!probe) toast(tr('No encontré {sym}.', { sym: label(symbol) })); return e.badSymbol ? false : null; }
      setStatus('err', tr('sin conexión'));
      if (!toastAct) toast(tr('No pude traer las velas. Reintento en 5 s.')); // sin tapar un «Deshacer»; el estado ya lo dice
      setTimeout(() => { if (my === loadSeq) load(symbol, interval); }, 5000);
      return null;
    }
    if (my !== loadSeq) return false;
    if (!rows.length) { liveStatus(); if (!probe) toast(tr('No encontré {sym}.', { sym: label(symbol) })); return false; }
    meta = rows.meta || null;
    if (meta && meta.name) cfg.names[symbol] = meta.name;
    const tab = cfg.tabs[cfg.tab]; // una carga pedida desde otra pestaña no llega hasta aquí: cambiar de pestaña la descarta
    cfg.symbol = tab.s = symbol; cfg.interval = tab.iv = interval; save(true);
    noMore = !rows.full; aggTail = rows.tail || []; sealed = false; dataAt = Date.now();
    swapping = true;
    try { setRows(rows); precision = detectPrecision(rows); present(); } finally { swapping = false; }
    resetView(false); // una escala movida a mano no sirve para otro par ni otra temporalidad
    syncBar();
    connect();
    return true;
  }
  // Lo que hay en D pasa a la gráfica: otro símbolo, otra temporalidad u otra pestaña.
  function present() {
    gen++; moreBusy = null; legendIdx = -1; futN = FUT_MIN;
    toolsDrop = 0; $('tools').style.marginTop = '';
    closeText(false);
    tool = draft = sel = hov = press = grab = cfgFor = null; syncTools(); // lo que se estuviera dibujando era de otra gráfica
    applyPrecision();
    chart.applyOptions({ timeScale: { timeVisible: ivMs(cfg.interval) < 864e5 } });
    renderAll(); placeTools();
  }

  // Abre un símbolo escrito a mano. Tantea en orden: Binance al contado (tal cual y con USDT), la
  // bolsa y los perpetuos; así "sol" es la cripto y "aapl" la acción. Se fuerza con "$eth" (bolsa)
  // o "btc.p" (perpetuo). Si nada de eso existe se abre lo que diga `alt` (la mejor sugerencia del
  // buscador: se escribió un nombre). Devuelve el símbolo que quedó abierto, o null.
  async function openSymbol(text, alt) {
    const typed = text.trim().toUpperCase().split(':').pop().replace(/[^A-Z0-9.$^=-]/g, '');
    let tries = [];
    if (!typed.replace(/[$.]/g, '')) { if (!alt) return null; } // nada que tantear (vacío, o un nombre en otro alfabeto)
    else if (typed[0] === '$' || /[\^=-]/.test(typed) || /\.(?!P$)/.test(typed)) tries = ['$' + typed.replace(/^\$+/, '')]; // solo puede ser bolsa
    else {
      const s = typed.replace(/\.P$/, '');
      const names = QUOTES.some((q) => s.length > q.length && s.endsWith(q)) ? [s, s + 'USDT'] : [s + 'USDT'];
      if (/.{3}USD$/.test(s)) names.unshift(s + 'T'); // ethusd → ETHUSDT
      const perps = names.map((n) => n + '.P');
      tries = typed.endsWith('.P') ? perps : [...names, '$' + s, ...perps];
    }
    // Si mientras se busca se cambia de pestaña o se abre otra cosa (un toque en la lista), eso manda.
    let down = false, seq = loadSeq;
    const tab = cfg.tabs[cfg.tab], gone = () => cfg.tabs[cfg.tab] !== tab || seq !== loadSeq;
    for (const t of tries.filter((x) => SYM_RE.test(x))) {
      const going = load(t, cfg.interval, true);
      seq = loadSeq; // el turno de esta carga
      const r = await going;
      if (gone()) return null;
      if (r) return t;
      if (r === null) down = true;
    }
    const id = !down && alt && await alt();
    if (gone()) return null;
    if (id) return openId(id);
    if (!tries.length) return null;
    toast(down ? tr('No pude consultar. Revisa la conexión.') : tr('No encontré {sym} en Binance ni en la bolsa.', { sym: typed.replace(/^\$/, '') }));
    syncBar();
    return null;
  }

  async function openId(id) { // abre un símbolo ya resuelto (elegido de las sugerencias) → él mismo, o null si no cargó
    const tab = cfg.tabs[cfg.tab];
    return (await load(id, cfg.interval)) && cfg.tabs[cfg.tab] === tab ? id : null;
  }
  // Enter en un campo de símbolo. Abre el renglón marcado si se eligió con las flechas o si es
  // igual a lo escrito (de una vez: es el mismo que saldría de tantear). Si no, lo escrito se tantea
  // como símbolo, igual que antes de que hubiera lista, y solo si no existe vale la mejor
  // sugerencia: así Enter abre lo mismo se teclee despacio o más rápido que la red. → el símbolo
  // abierto, o null.
  async function openTyped(text) {
    const s = sug, top = s && s.rows[s.i];
    sugHide();
    // Una acción igual a lo escrito solo es segura con el catálogo de Binance a la vista: la cripto va primero.
    if (top && (s.moved || (!top.tier && (!top.g || (top.g === 1 && cat.spot.length))))) return openId(top.id);
    // La mejor sugerencia, con lo que la bolsa alcance a contestar en 2,5 s.
    return openSymbol(text, s && (async () => { await Promise.race([ask(text), new Promise((go) => setTimeout(go, 2500))]); const r = rank(text)[0]; return r ? r.id : null; }));
  }

  // ---------- El futuro ----------
  // A la derecha de la última vela van velas vacías con la hora que les tocará: así el eje y el
  // cursor dicen la fecha también hacia adelante, y un dibujo puesto ahí cae en su vela cuando
  // llegue. En Binance es una vela tras otra. La bolsa cierra de noche y los fines de semana: se
  // repite el horario de la última semana (para cada día, la semana que más velas tenga de las dos
  // últimas, que así un festivo no deja un hueco). Los festivos que vienen no se conocen.
  const WEEK = 6048e5, DAY = 864e5, FUT_MIN = 500, FUT_MAX = 5000;
  let futN = FUT_MIN, tplC = {};
  function tpl() { // → { last, step, slots }: slots = a qué distancia de la última vela abre cada vela de la semana siguiente (null = una tras otra)
    const T = D.ms, n = T.length, last = T[n - 1];
    if (tplC.T === T && tplC.n === n && tplC.last === last && tplC.sym === cfg.symbol && tplC.iv === cfg.interval) return tplC;
    const step = ivMs(cfg.interval), have = last - T[0];
    let slots = null;
    if (!marketOf(cfg.symbol).ws && step < WEEK && have >= WEEK) {
      const A = [0, 1].map(() => Array.from({ length: 7 }, () => [])); // [semana][día] → velas
      for (let i = n - 1; i >= 0 && T[i] > last - (have >= 2 * WEEK ? 2 : 1) * WEEK; i--) {
        const w = T[i] > last - WEEK ? 0 : 1, off = T[i] - (last - (w + 1) * WEEK);
        A[w][Math.ceil(off / DAY) - 1].unshift(off);
      }
      slots = A[0].flatMap((a, d) => (A[1][d].length > a.length ? A[1][d] : a));
    }
    tplC = { sym: cfg.symbol, iv: cfg.interval, T, n, last, step, slots: slots && slots.length ? slots : null, skip: 0 };
    // Una vela del horario que ya debió cerrar y no llegó (un festivo) no es futuro: se salta.
    if (tplC.slots) tplC.skip = opened(tplC, Date.now() - step);
    return tplC;
  }
  function opened(c, ms) { // cuántas velas del horario abren después de la última y hasta esa hora
    const x = ms - c.last;
    if (x <= 0) return 0;
    if (!c.slots) return countIv(c.iv, c.last, ms);
    const m = Math.ceil(x / WEEK) - 1, r = x - m * WEEK;
    let k = 0;
    while (k < c.slots.length && c.slots[k] <= r) k++;
    return m * c.slots.length + k;
  }
  function futAt(k) { // apertura (ms) de la vela k-ésima después de la última; k = 0 es la siguiente
    const c = tpl(), S = c.slots && c.slots.length;
    k += c.skip;
    return S ? c.last + Math.floor(k / S) * WEEK + c.slots[k % S] : addIv(c.iv, c.last, k + 1);
  }
  function futCount(ms) { const c = tpl(); return Math.max(0, opened(c, ms) - c.skip); } // cuántas velas futuras han abierto a esa hora
  let futT = []; // el tiempo de cada vela futura en la gráfica
  function setFuture() {
    let t = D.t[D.t.length - 1];
    futT = D.ms.length ? Array.from({ length: futN }, (_, k) => (t = wall(futAt(k), t))) : [];
    futS.setData(futT.map((time) => ({ time })));
  }

  // Más historia al desplazarse a la izquierda; más futuro si se va muy a la derecha.
  // Meter la historia nueva recalcula y repinta todas las series: en pleno arrastre eso traba el
  // gesto. Se espera a que el dedo suelte y la inercia pare (o a que lleve un rato quieto).
  const touching = new Set();
  let lastPan = 0;
  el.addEventListener('pointerdown', (e) => touching.add(e.pointerId));
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => touching.delete(e.pointerId));
  function chartSettled() {
    return new Promise((go) => {
      const check = () => { const still = performance.now() - lastPan; (touching.size ? still < 1000 : still < 200) ? setTimeout(check, 100) : go(); };
      check();
    });
  }
  chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
    lastPan = performance.now();
    syncLast(r);
    if (r && D.t.length && futN < FUT_MAX && r.to > D.t.length + futN - 100) { futN = Math.min(FUT_MAX, Math.ceil(r.to) - D.t.length + 400); setFuture(); }
    if (!r || r.from > 40 || moreBusy || noMore || D.t.length >= MAX_BARS || !D.t.length || Date.now() < moreAfter) return;
    loadMore();
  });
  async function loadMore() {
    const tok = moreBusy = {};
    const my = gen, first = D.ms[0];
    try {
      const rows = await fetchBars(cfg.symbol, cfg.interval, `&endTime=${first - 1}`);
      if (my !== gen) return;
      if (!rows.full) noMore = true;
      if (!rows.length) return;
      await chartSettled();
      if (my !== gen || D.ms[0] !== first) return; // mientras tanto cambió la historia
      const old = { ...D };
      swapping = true;
      try {
        for (const k in D) D[k] = [];
        for (const r of rows) push(r);
        const n = D.t.length;
        for (const k in D) D[k] = D[k].concat(old[k]);
        for (let i = n; i < D.t.length; i++) D.t[i] = wall(D.ms[i], D.t[i - 1]);
        legendIdx = -1;
        renderAll();
      } finally { swapping = false; }
    } catch { moreAfter = Date.now() + 5000; }
    finally { if (moreBusy === tok) moreBusy = null; }
  }

  // Funde las velas más recientes con las que hay. Si solo cambió la última, basta un retoque;
  // si hay velas nuevas o corregidas, se repinta. Devuelve false cuando no empatan (hueco grande).
  function applyTail(rows, startMs) { // rows = todo lo que la fuente tiene desde startMs
    const n = D.ms.length, from = D.ms.lastIndexOf(startMs);
    if (from < 0 || rows.full) return false;
    if (rows.tail) aggTail = rows.tail;
    const same = (r, i) => i < n && D.ms[i] === r[0] && D.o[i] === +r[1] && D.h[i] === +r[2] && D.l[i] === +r[3] && D.c[i] === +r[4] && D.v[i] === +r[5];
    const last = rows.length - 1;
    const body = from + rows.length === n && rows.every((r, k) => k === last || same(r, from + k)); // todo igual salvo, quizá, la última
    if (body && same(rows[last], n - 1)) return true;
    sealed = false; // lo que cambia aquí es de paso hasta que el stream dé el cierre
    // La consulta va atrás del stream, que ya abrió la vela siguiente: se corrige lo que trae y esa se queda.
    if (marketOf(cfg.symbol).ws && last >= 0 && rows[last][0] < D.ms[n - 1] && rows.every((r, k) => D.ms[from + k] === r[0])) {
      rows.forEach((r, k) => { const i = from + k; D.o[i] = +r[1]; D.h[i] = +r[2]; D.l[i] = +r[3]; D.c[i] = +r[4]; D.v[i] = +r[5]; });
      schedule(true);
      return true;
    }
    if (body) {
      const r = rows[last];
      D.o[n - 1] = +r[1]; D.h[n - 1] = +r[2]; D.l[n - 1] = +r[3]; D.c[n - 1] = +r[4]; D.v[n - 1] = +r[5];
      schedule(false);
      return true;
    }
    for (const k in D) D[k].length = from;
    for (const r of rows) push(r);
    schedule(true);
    return true;
  }

  // Desde dónde se pide la cola: la penúltima vela, que así queda con su cierre definitivo. Si se
  // agrega y dos velas no caben en una página, la última.
  function tailStart() {
    const n = D.ms.length, p = planOf(cfg.symbol, cfg.interval);
    return D.ms[Math.max(0, n - (p.agg && 2 * ivMs(cfg.interval) / ivMs(p.base) >= PAGE - 2 ? 1 : 2))];
  }
  // Rellena lo que faltó mientras el stream estuvo caído. Va una a la vez por gráfica: con un hueco,
  // cada mensaje del stream pide otra; las que llegan entretanto se resuelven con una más al final, y
  // si la red falla se espera antes de insistir.
  let syncing = { gen: -1 };
  async function resync() {
    if (!D.ms.length) return;
    if (syncing.gen === gen) { syncing.again = true; return; }
    const s = syncing = { gen, again: false }, q = loadSeq;
    let ok = false;
    try {
      const start = tailStart();
      const rows = await fetchBars(cfg.symbol, cfg.interval, `&startTime=${start}`);
      if (s.gen !== gen) return;
      ok = !rows.length || applyTail(rows, start) || q !== loadSeq || await load(cfg.symbol, cfg.interval) !== null; // q: entretanto se eligió otra cosa, que manda
    } catch { /* se reintenta abajo */ }
    if (s.gen !== gen) return; // otra gráfica: la suya va aparte
    if (ok) { dataAt = restAt = Date.now(); if (marketOf(cfg.symbol).ws) wsStatus(); }
    setTimeout(() => {
      if (syncing !== s) return;
      syncing = { gen: -1 };
      if ((!ok || s.again) && s.gen === gen) resync();
    }, ok ? 0 : 5000);
  }

  // La bolsa no tiene stream: se vuelve a pedir la cola cada 5 s, o cada minuto si está cerrada.
  let pollTimer = 0, pollFails = 0;
  function armPoll(ms) { clearTimeout(pollTimer); pollTimer = setTimeout(poll, ms); }
  function pollStatus() {
    if (!meta || !meta.open) { setStatus('', tr('mercado cerrado')); return; }
    const lag = Math.round((Date.now() - meta.at) / 60000); // desde el último negocio
    if (lag >= 3) setStatus('wait', tr('dato de hace {n} min', { n: lag })); else setStatus('live', tr('en vivo'));
  }
  async function poll() {
    const my = gen, n = D.ms.length, q = loadSeq;
    if (document.hidden || !n) return; // se reanuda al volver a la pestaña
    try {
      const start = tailStart();
      const rows = await fetchBars(cfg.symbol, cfg.interval, `&startTime=${start}`, 15000);
      if (my !== gen) return;
      if (rows.meta) meta = rows.meta;
      if (rows.length && !applyTail(rows, start)) { if (q === loadSeq) load(cfg.symbol, cfg.interval); else armPoll(5000); return; }
      if (tplC.slots && D.ms.length && futAt(0) + tplC.step <= Date.now()) { tplC = {}; setFuture(); } // la que venía no llegó: el futuro se corre
      pollFails = 0; pollStatus();
    } catch {
      if (my !== gen) return;
      if (++pollFails >= 2) setStatus('wait', tr('reconectando'));
    }
    armPoll(pollFails || (meta && meta.open) ? 5000 : 60000);
  }
  function liveStatus() { // estado de la conexión del símbolo que está en pantalla
    if (!D.ms.length) setStatus('wait', tr('sin datos'));
    else if (!marketOf(cfg.symbol).ws) pollStatus();
    else wsStatus();
  }
  function wsStatus() { // cripto: por el stream o, si no abre, preguntando cada 10 s (ver watch)
    if (ws && ws.readyState === 1) setStatus('live', tr('en vivo'));
    else if (Date.now() - restAt < 25000) setStatus('live', tr('cada 10 s'));
    else setStatus('wait', tr('reconectando'));
  }

  // ---------- Datos: stream en vivo ----------
  let ws = null, wsAt = 0, wsHost = 0, wsRetry = 0, wsTimer = 0, lastMsg = 0, wasDown = false;
  let dataAt = 0, restAt = 0; // última vez que llegaron datos de la gráfica que se ve; restAt: por consulta, tras un resync
  function closeWs() {
    clearTimeout(wsTimer); clearTimeout(pollTimer);
    const s = ws; ws = null;
    if (!s) return;
    s.onclose = s.onmessage = s.onerror = s.onopen = null;
    // Cerrarlo antes de que abra deja un error en la consola: se espera a que abra. Pero uno colgado se
    // cierra ya, que mientras espere el navegador no abre otro al mismo servidor.
    if (s.readyState === 0 && Date.now() - wsAt < 3000) s.onopen = () => s.close();
    else try { s.close(); } catch { /* ya cerrado */ }
  }
  function connect() {
    closeWs();
    if (napping) return; // en el teléfono, fuera de la vista: se abre al volver
    const hosts = marketOf(cfg.symbol).ws, raw = rawOf(cfg.symbol);
    if (!hosts) { pollFails = 0; pollStatus(); armPoll(meta && meta.open ? 5000 : 60000); return; }
    const base = planOf(cfg.symbol, cfg.interval).base;
    const s = new WebSocket(`${hosts[wsHost % hosts.length]}/ws/${raw.toLowerCase()}@kline_${base}`);
    ws = s; wsAt = Date.now();
    let opened = false;
    // Cada intento lleva plazo: con una red que se traga los paquetes, uno colgado tardaba minutos en fallar.
    setTimeout(() => { if (ws === s && !opened) { wsHost++; wsRetry++; wasDown = true; connect(); } }, Math.min(40000, 5000 * 2 ** wsRetry));
    s.onopen = () => {
      opened = true; wsRetry = 0; lastMsg = Date.now();
      setStatus('live', tr('en vivo'));
      if (wasDown) { wasDown = false; resync(); }
    };
    s.onmessage = (ev) => {
      lastMsg = dataAt = Date.now();
      let k;
      try { const m = JSON.parse(ev.data), off = m.E - Date.now(); k = m.k; if (off === off) skew = Math.abs(off) > 2000 ? off : 0; } catch { return; }
      if (k && k.s === raw && k.i === base) { if (base === cfg.interval) onKline(k); else onBaseKline(k, base); }
    };
    s.onclose = () => {
      if (ws !== s) return;
      ws = null; wasDown = true;
      if (!opened) wsHost++;
      wsStatus();
      wsTimer = setTimeout(connect, Math.min(30000, 1000 * 2 ** wsRetry++));
    };
  }
  function onKline(k) {
    const last = D.ms.length - 1;
    if (last < 0) return;
    if (k.t === D.ms[last]) {
      D.o[last] = +k.o; D.h[last] = +k.h; D.l[last] = +k.l; D.c[last] = +k.c; D.v[last] = +k.v;
      sealed = !!k.x;
      schedule(false);
    } else if (k.t === addIv(cfg.interval, D.ms[last], 1)) {
      newBar(k);
      push([k.t, k.o, k.h, k.l, k.c, k.v]);
      if (D.ms.length > MAX_BARS + 500) for (const key in D) D[key].splice(0, 500);
      schedule(true);
    } else if (k.t > D.ms[last]) {
      resync();
    }
  }
  // Llega la vela siguiente. Si el stream no dio el cierre de la anterior (cerró mientras se conectaba),
  // la que hay quedó con un precio de paso: se pide de nuevo.
  function newBar(k) { if (!sealed) setTimeout(resync, 0); sealed = !!k.x; }
  // Al agregar llegan velas de la base: se funden en la última (o abren la siguiente).
  function onBaseKline(k, base) {
    const last = D.ms.length - 1;
    if (last < 0) return;
    const r = [k.t, k.o, k.h, k.l, k.c, k.v], b = bucketOf(cfg.interval, k.t), tl = aggTail[aggTail.length - 1];
    if (b === D.ms[last]) {
      if (tl && k.t === tl[0]) { aggTail[aggTail.length - 1] = r; sealed = !!k.x; }
      else if (!tl || k.t === addIv(base, tl[0], 1)) { aggTail.push(r); newBar(k); }
      else { if (k.t > tl[0]) resync(); return; }
      const a = aggregate(aggTail, cfg.interval)[0];
      D.o[last] = +a[1]; D.h[last] = +a[2]; D.l[last] = +a[3]; D.c[last] = +a[4]; D.v[last] = +a[5];
      schedule(false);
    } else if (b === addIv(cfg.interval, D.ms[last], 1) && (!tl || k.t === addIv(base, tl[0], 1))) {
      aggTail = [r]; newBar(k);
      push([b, k.o, k.h, k.l, k.c, k.v]);
      if (D.ms.length > MAX_BARS + 500) for (const key in D) D[key].splice(0, 500);
      schedule(true);
    } else if (b > D.ms[last]) {
      resync();
    }
  }
  // Vigila que la cripto siga llegando. Hay redes (oficinas, antivirus) que cortan el stream, y tras
  // suspender el equipo puede quedar mudo sin cerrarse: a los 10 s sin datos (15 s si el stream dice
  // estar abierto: un par con pocos negocios calla de verdad) se pregunta por consulta, y se sigue así
  // cada 10 s hasta que vuelva. A los dos minutos mudo se abre otro.
  setInterval(() => {
    if (!D.ms.length || document.hidden || !marketOf(cfg.symbol).ws) return;
    const up = ws && ws.readyState === 1, now = Date.now();
    if (up && now - lastMsg > 120000) { wasDown = true; connect(); }
    if (now - dataAt > (up ? 15000 : 9500)) resync();
    if (!up) wsStatus();
  }, 2500);
  // En el teléfono, tras un minuto fuera de la vista el stream se suelta: nadie lo mira y gasta datos
  // y batería. En el computador sigue, que el precio va en el título de la pestaña. Al volver, lo que
  // pasó entretanto se pide enseguida, sin esperar a que el stream abra.
  let napTimer = 0, napping = false;
  document.addEventListener('visibilitychange', () => {
    clearTimeout(napTimer);
    if (document.hidden) { if (touchUi.matches) napTimer = setTimeout(() => { napping = true; if (marketOf(cfg.symbol).ws) closeWs(); }, 60000); return; }
    const slept = napping;
    napping = false;
    if (!D.ms.length || !marketOf(cfg.symbol).ws) return;
    if (Date.now() - dataAt > 5000) resync();
    // Hay teléfonos que cortan la red a los segundos de salir: el intento hecho entretanto queda colgado.
    if (slept || !ws || ws.readyState !== 1) { wasDown = true; wsRetry = 0; connect(); }
  });
  addEventListener('online', () => { if (D.ms.length) { wasDown = true; wsRetry = 0; connect(); } });

  // ---------- Barra superior ----------
  const symIn = $('sym'), statusEl = $('status'), toastEl = $('toast');
  function setStatus(cls, text) { statusEl.className = cls; statusEl.textContent = text; }
  let toastTimer = 0, toastAct = null; // toastAct: lo que hace el botón del aviso que se ve
  function hideToast() { clearTimeout(toastTimer); toastEl.hidden = true; toastAct = null; }
  // act y name: un botón (por defecto «Deshacer»). calm: no es una falla.
  function toast(text, act, name, calm) {
    toastEl.replaceChildren(mk('span', '', text));
    toastEl.classList.toggle('calm', !!(act || calm)); toastAct = act || null;
    if (act) {
      const b = toastEl.appendChild(mk('button', '', name || tr('Deshacer'))); b.type = 'button';
      b.addEventListener('click', () => { hideToast(); act(); });
    }
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, act ? 7000 : 4000);
  }
  const short = (id) => { const s = rawOf(id); return s.endsWith('USDT') && s.length > 4 ? s.slice(0, -4) : s; };

  function syncBar() {
    if (document.activeElement !== symIn) symIn.value = cfg.symbol; // lo que se esté escribiendo no se pisa
    symIn.placeholder = cfg.symbol;
    const isFav = inList(cfg.symbol);
    $('fav').textContent = isFav ? '★' : '☆';
    $('fav').classList.toggle('on', isFav);
    $('side').hidden = !cfg.side;
    $('sideBtn').classList.toggle('on', cfg.side);
    renderSide(); syncTabs();
    renderIvs();
    $('logBtn').classList.toggle('on', cfg.log);
    syncBack();
  }
  // Temporalidades: las de siempre y las guardadas, de la más corta a la más larga. La que se ve,
  // si no es de la barra, sale punteada hasta que se guarde. "+" abre el campo para escribir otra.
  const barIvs = () => [...new Set([...BASE_IVS, ...cfg.ivs])].sort(byLen);
  const ivBox = $('ivBox'), ivIn = $('ivIn');
  function renderIvs() {
    const list = [...new Set([...barIvs(), cfg.interval])].sort(byLen);
    $('ivs').replaceChildren(...list.map((iv) => {
      const b = mk('button', iv === cfg.interval ? 'on' : '', ivLabel(iv)); b.type = 'button'; b.dataset.iv = iv;
      if (!barIvs().includes(iv)) { b.classList.add('tmp'); b.title = tr('Sin guardar: "+" para dejarla en la barra'); }
      return b;
    }));
    $('ivAdd').classList.toggle('on', !ivBox.hidden);
    const nav = $('ivs'), on = nav.querySelector('.on'); // si la fila se desliza, la que se ve queda a la vista
    if (on && nav.scrollWidth > nav.clientWidth) {
      const l = on.offsetLeft - nav.offsetLeft, r = l + on.offsetWidth;
      if (l < nav.scrollLeft) nav.scrollLeft = l; else if (r > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = r - nav.clientWidth;
    }
    syncIvBox();
  }
  function syncIvBox() {
    if (ivBox.hidden) return;
    const iv = cfg.interval, mine = cfg.ivs.includes(iv), sv = $('ivSave');
    sv.hidden = BASE_IVS.includes(iv);
    sv.textContent = tr(mine ? 'Quitar {iv} de la barra' : 'Guardar {iv} en la barra', { iv: ivLabel(iv) });
    sv.dataset.act = mine ? 'drop' : 'keep';
    $('ivSaved').replaceChildren(...cfg.ivs.slice().sort(byLen).map((x) => {
      const c = mk('span', 'chip'), go = mk('button', x === iv ? 'on' : '', ivLabel(x)), del = mk('button', 'del', '×');
      go.type = del.type = 'button'; go.dataset.iv = del.dataset.drop = x; del.title = tr('Quitar {iv} de la barra', { iv: ivLabel(x) });
      c.append(go, del); return c;
    }));
    $('ivSavedRow').hidden = !cfg.ivs.length;
  }
  function openIvBox(on) {
    ivBox.hidden = !on;
    if (on) {
      const r = $('ivAdd').getBoundingClientRect();
      ivBox.style.top = `${r.bottom + 4}px`;
      ivBox.style.left = `${Math.max(4, Math.min(r.left, innerWidth - 240))}px`;
      ivIn.value = ''; ivIn.focus();
    }
    renderIvs(); syncBack();
  }
  function setIvs(list) { cfg.ivs = list.slice(0, 12); save(); renderIvs(); }
  $('ivAdd').addEventListener('click', () => openIvBox(ivBox.hidden));
  $('ivs').addEventListener('click', (e) => {
    const iv = e.target.dataset.iv;
    if (iv && iv !== cfg.interval) load(cfg.symbol, iv);
  });
  $('ivForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const iv = parseIv(ivIn.value);
    if (!iv) { toast(tr('Escribe un número y su unidad: 45m, 2h, 3D, 2S, 6M, 2A.')); return; }
    if (!planOf(cfg.symbol, iv)) { toast(tr('{iv} no se puede armar para {sym}.', { iv: ivLabel(iv), sym: label(cfg.symbol) })); return; }
    ivIn.value = ''; ivIn.blur();
    if (iv !== cfg.interval) load(cfg.symbol, iv);
  });
  ivIn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); openIvBox(false); } });
  ivBox.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'ivSave') {
      const iv = cfg.interval, keep = b.dataset.act === 'keep';
      setIvs(keep ? [...cfg.ivs, iv] : cfg.ivs.filter((x) => x !== iv));
      if (keep) openIvBox(false);
    } else if (b.dataset.drop) setIvs(cfg.ivs.filter((x) => x !== b.dataset.drop));
    else if (b.dataset.iv && b.dataset.iv !== cfg.interval) load(cfg.symbol, b.dataset.iv);
  });
  addEventListener('pointerdown', (e) => { if (!ivBox.hidden && !ivBox.contains(e.target) && e.target.id !== 'ivAdd') openIvBox(false); });
  $('fav').addEventListener('click', () => { // ☆: mete o saca de la lista el símbolo que se está viendo
    if (inList(cfg.symbol)) dropFromLists(cfg.symbol);
    else { const l = homeSection(cfg.symbol); l.items.push(cfg.symbol); l.open = true; }
    commitLists();
  });
  $('sideBtn').addEventListener('click', () => { cfg.side = !cfg.side; save(); syncBar(); });
  $('mkt').addEventListener('change', (e) => {
    const s = e.target.value;
    e.target.value = ''; e.target.blur(); // vuelve a decir "Acciones" y suelta el teclado
    if (s && s !== cfg.symbol) load(s, cfg.interval);
  });
  $('symForm').addEventListener('submit', (e) => { e.preventDefault(); openTyped(symIn.value); symIn.blur(); });
  // Con mouse, lo que hay queda seleccionado y escribir lo reemplaza. Con el dedo, seleccionar saca
  // las asas y el menú de copiar de Android justo donde va la lista: el campo se vacía y el símbolo
  // que se ve queda de fondo. Es type=search para que Chrome no ponga su barra de autocompletar
  // (contraseñas, tarjetas) encima del teclado, que se come un renglón y medio de la lista.
  symIn.addEventListener('focus', () => { if (touchUi.matches) symIn.value = ''; else symIn.select(); });
  symIn.addEventListener('blur', () => { symIn.value = cfg.symbol; });
  $('logBtn').addEventListener('click', () => {
    cfg.log = !cfg.log; save();
    chart.priceScale('right', 0).setAutoScale(true); // la librería no convierte una escala movida a mano al cambiar de modo
    applyCfg();
  });

  $('viewBtn').addEventListener('click', () => resetView(true));

  // Teclado: R (o Alt+R) reinicia la vista; cualquier otra letra empieza a buscar un símbolo,
  // como en TradingView. R seguida enseguida de otra letra es un símbolo que empieza por R.
  // Alt + T, H, C, X, M, F o P arma una herramienta de dibujo; Supr borra el dibujo seleccionado.
  // Ctrl + Z deshace y Ctrl + Mayús + Z (o Ctrl + Y) rehace.
  // Alt + N abre una pestaña, Alt + W cierra la que se ve y Alt + 1…9 va a esa pestaña (9 = la última).
  let rAt = 0;
  addEventListener('keydown', (e) => {
    if (!menuEl.hidden) { closeMenu(); if (e.key === 'Escape') return; }
    if (e.key === 'Escape') {
      if (!$('pic').hidden) { hidePic(); syncBack(); return; }
      if (!shareBox.hidden) { openShare(false); return; }
      if (!ivBox.hidden) { openIvBox(false); return; }
      if (editing) closeText(false); else if (tool) arm(null); else if (cfgFor) { cfgFor = null; syncTools(); } else select(null);
      $('cfg').hidden = true; $('cfgBtn').classList.remove('on'); symIn.blur(); syncBack(); return;
    }
    const ae = document.activeElement, tag = ae && ae.tagName;
    const typing = tag === 'SELECT' || (tag === 'INPUT' && !/^(checkbox|color)$/.test(ae.type)); // una casilla no es escribir
    if (!typing && (e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key)) { // Ctrl+Z deshace; con Mayús, o Ctrl+Y, rehace. En un campo, lo del navegador
      e.preventDefault(); undo(e.shiftKey || /y/i.test(e.key)); return;
    }
    if (typing || e.ctrlKey || e.metaKey) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); removeSel(); return; }
    if (e.altKey && /^[1-9]$/.test(e.key)) { e.preventDefault(); showTab(e.key === '9' ? cfg.tabs.length - 1 : e.key - 1); return; }
    if (e.key === 'End') { e.preventDefault(); goLast(); return; }
    if (!/^[a-zA-Z]$/.test(e.key)) return;
    if (e.altKey && /^[nw]$/i.test(e.key)) {
      e.preventDefault();
      if (!e.repeat) { if (/n/i.test(e.key)) openTab(DEFAULTS.symbol); else closeTab(cfg.tab); }
      return;
    }
    const isR = e.key === 'r' || e.key === 'R', fibKey = e.altKey && { t: 'line', h: 'hline', c: 'rect', x: 'text', m: 'rule', f: 'ret', p: 'phy', l: 'long', s: 'short' }[e.key.toLowerCase()];
    if (fibKey) { e.preventDefault(); if (!e.repeat) arm(fibKey); return; }
    if (isR || e.altKey) {
      if (isR && !e.repeat) { e.preventDefault(); resetView(true); rAt = e.altKey ? 0 : Date.now(); }
      return;
    }
    symIn.focus();
    if (Date.now() - rAt < 800) { symIn.value = 'R'; symIn.setSelectionRange(1, 1); }
    rAt = 0;
  });

  // ---------- Buscador ----------
  // Mientras se escribe un símbolo sale debajo lo que coincide, para elegirlo con ↑ ↓ y Enter o con
  // un clic. Al instante, lo que la app ya sabe: la lista propia, el menú Acciones y los pares y
  // perpetuos de Binance (su catálogo se baja una vez al día y queda ordenado por volumen). Un
  // momento después se suma lo que la bolsa conoce por símbolo o por nombre (el servidor propio le
  // pregunta a Yahoo). Arriba lo que es igual a lo escrito, luego lo que empieza así y al final lo
  // que coincide por el nombre; en cada grupo, primero lo de la lista propia.
  const sugEl = $('sug'), SUG_MAX = 8, CAT = 'velas.cat.v1';
  const COINS = {}; // nombre de las criptos más buscadas; el de las demás llega cuando la bolsa las nombra
  for (const x of ('BTC Bitcoin,ETH Ethereum,SOL Solana,XRP XRP,BNB BNB,DOGE Dogecoin,ADA Cardano,TRX TRON,LINK Chainlink,AVAX Avalanche,'
    + 'SUI Sui,XLM Stellar,LTC Litecoin,BCH Bitcoin Cash,DOT Polkadot,HBAR Hedera,SHIB Shiba Inu,TON Toncoin,UNI Uniswap,NEAR NEAR Protocol,'
    + 'AAVE Aave,PEPE Pepe,ETC Ethereum Classic,APT Aptos,ICP Internet Computer,ONDO Ondo,ARB Arbitrum,OP Optimism,ATOM Cosmos,FIL Filecoin,'
    + 'INJ Injective,TAO Bittensor,ZEC Zcash,ALGO Algorand,RENDER Render,SEI Sei,TIA Celestia,WLD Worldcoin,ENA Ethena,HYPE Hyperliquid,'
    + 'POL Polygon,XMR Monero,PAXG PAX Gold,USDC USD Coin').split(',')) { const i = x.indexOf(' '); COINS[x.slice(0, i)] = x.slice(i + 1); }
  const TAGS = { ETF: 'ETF', INDEX: 'Índice', FUTURE: 'Futuro', CURRENCY: 'Divisa', MUTUALFUND: 'Fondo' }; // clase de Yahoo → etiqueta; las acciones llevan su bolsa
  const kindOf = (id) => (id[0] === '$' ? 1 : id.endsWith('.P') ? 3 : id.endsWith('USDT') ? 0 : 2); // cripto en USDT, bolsa, otro par, perpetuo
  const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); // "Petróleo WTI" → "petroleo wti"
  // Lo escrito → [texto a buscar, clase forzada]: "$eth" es solo bolsa y "btc.p" solo perpetuos; "BINANCE:BTCUSDT" es BTCUSDT.
  function parseQ(text) {
    const q = text.toUpperCase().split(':').pop().trim();
    return q[0] === '$' ? [q.slice(1).trim(), 1] : q.endsWith('.P') ? [q.slice(0, -2), 3] : [q, -1];
  }

  // Catálogo de Binance: ids del más negociado al menos. Se guarda en el aparato y se renueva al día.
  let cat = { at: 0, spot: [], perp: [] }, spotSet = new Set(), catBusy = false;
  function setCat(c) { cat = c; spotSet = new Set(c.spot); }
  try {
    const c = JSON.parse(localStorage.getItem(CAT));
    if (c && typeof c.spot === 'string' && typeof c.perp === 'string') setCat({ at: +c.at || 0, spot: c.spot.split(',').filter((x) => SYM_RE.test(x)), perp: c.perp.split(',').filter((x) => SYM_RE.test(x)) });
  } catch { /* sin almacenamiento o ilegible: se baja de nuevo */ }
  async function loadCat() {
    if (catBusy || Date.now() - cat.at < 864e5) return;
    catBusy = true;
    const get = async (m, path) => {
      for (const host of m.rest) { try { const r = await ask4(host + path, 15000); if (r.ok) return r.body; } catch { /* el siguiente */ } }
      return null;
    };
    // Sin los pares retirados (su último día de negocios quedó atrás) ni los futuros con vencimiento (BTCUSDT_261225).
    const live = (rows, tail) => {
      if (!Array.isArray(rows)) return null;
      const now = rows.reduce((m, r) => Math.max(m, r.closeTime), 0), usdt = (r) => r.symbol.endsWith('USDT');
      return rows.filter((r) => r.count > 0 && now - r.closeTime < 1728e5 && SYM_RE.test(r.symbol))
        .sort((a, b) => usdt(b) - usdt(a) || (usdt(a) ? b.quoteVolume - a.quoteVolume : b.count - a.count)).map((r) => r.symbol + tail);
    };
    const [a, b] = await Promise.all([get(MARKETS.spot, '/api/v3/ticker/24hr?type=MINI'), get(MARKETS.perp, '/fapi/v1/ticker/24hr')]);
    const spot = live(a, ''), perp = live(b, '.P');
    catBusy = false;
    if (!spot && !perp) return; // sin red: se reintenta la próxima vez que se escriba
    setCat({ at: spot ? Date.now() : cat.at, spot: spot || cat.spot, perp: perp || cat.perp });
    try { localStorage.setItem(CAT, JSON.stringify({ at: cat.at, spot: cat.spot.join(), perp: cat.perp.join() })); } catch { /* sin almacenamiento */ }
    if (sug) paint(sug);
  }

  // Lo que la bolsa contestó a cada búsqueda: lo escrito → [[símbolo, nombre, bolsa, clase]…].
  const found = new Map(), asking = new Map();
  const known = (text) => { const [Q, only] = parseQ(text); return !Q || only === 3 || found.has(Q.toLowerCase()); }; // no hay qué preguntar, o ya contestó
  function ask(text) { // pregunta por lo escrito (una vez) → promesa que termina cuando contestó o no pudo
    const q = parseQ(text)[0].toLowerCase();
    if (known(text)) return Promise.resolve();
    if (!asking.has(q)) {
      asking.set(q, fetch(`${API}/search?q=${encodeURIComponent(q)}${YO}`, AbortSignal.timeout ? { signal: AbortSignal.timeout(6000) } : {}) // una respuesta lenta todavía sirve: la lista se completa al llegar
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (j && Array.isArray(j.rows)) { if (found.size > 300) found.clear(); found.set(q, j.rows); } })
        .catch(() => { /* sin red o sin respuesta: queda lo que la app ya sabe */ })
        .then(() => { asking.delete(q); }));
    }
    return asking.get(q);
  }

  // Lo escrito → hasta SUG_MAX renglones { id, name, tag, tier, fav, g, hl }, el mejor primero.
  // tier: 0 es igual a lo escrito, 1 empieza así, 2 coincide el nombre, 3 solo lo relaciona la bolsa.
  function rank(text) {
    const [Q, only] = parseQ(text), qn = norm(Q), out = new Map();
    if (!Q) return [];
    const usdT = /.{3}USD$/.test(Q) ? `${Q}T` : ''; // "ethusd" es ETHUSDT, como al tantear lo escrito
    const add = (id, pop, name, tag, far) => {
      const kind = kindOf(id), had = out.get(id);
      if (only >= 0 && kind !== only) return;
      if (had) { had.name = had.name || name; had.tag = had.tag || tag; return; }
      const raw = rawOf(id), key = short(id);
      if (kind !== 1) { name = name || COINS[key] || (kind === 3 && NAMES['$' + key]) || ''; tag = kind === 3 ? 'Perpetuo' : 'Cripto'; } // el perpetuo de una acción lleva su nombre
      const named = (x) => x && ` ${norm(x)}`.includes(` ${qn}`); // en inglés vale también el nombre en español del menú Acciones ("petroleo")
      const tier = raw === Q || key === Q || raw === usdT ? 0 : raw.replace(/^\^/, '').startsWith(Q) ? 1 : qn.length > 1 && (named(name) || named(NAMES_ES[id])) ? 2 : far ? 3 : -1;
      if (tier < 0) return;
      const g = kind === 2 && !tier ? 0 : kind; // un par escrito entero (ETHBTC) vale como la cripto en USDT
      if (!tier) pop = raw === usdT ? 0 : raw === Q ? 1 : 2; // entre los iguales: el mismo orden en que se tantean
      out.set(id, { id, name, tag, tier, fav: inList(id), g, pop, hl: key.startsWith(Q) ? Q.length : Q.startsWith(key) ? key.length : 0 });
    };
    let n = 0;
    for (const l of cfg.lists) for (const id of l.items) add(id, n++, NAMES[id] || cfg.names[id], GROUP[id]);
    n = 0;
    for (const id of Object.keys(NAMES)) add(id, n++, NAMES[id], GROUP[id]);
    cat.spot.forEach((id, i) => add(id, i));
    cat.perp.forEach((id, i) => add(id, i));
    (found.get(Q.toLowerCase()) || []).forEach((x, i) => {
      if (!Array.isArray(x) || !SYM_RE.test('$' + x[0])) return;
      const [sym, name, exch, type] = x;
      if (type !== 'CRYPTOCURRENCY') { add('$' + sym, 60 + 20 * i, name, TAGS[type] || exch, true); return; } // lo primero que nombra la bolsa vale como una cripto del puesto 60
      const base = sym.endsWith('-USD') ? sym.slice(0, -4) : '', id = base + 'USDT'; // BTC-USD es el BTCUSDT de Binance
      if (!spotSet.has(id)) return;
      if (!COINS[base] && name) COINS[base] = name.replace(/ USD$/i, '');
      add(id, i, COINS[base], '', true);
    });
    // Entre los iguales a lo escrito manda el orden de siempre (cripto, bolsa, perpetuo), esté o no
    // en la lista propia: es lo que abre Enter. En los demás grupos va primero lo de la lista propia,
    // y cripto y bolsa se alternan (una y una) empezando por la que tenga el símbolo más conocido:
    // NVDA antes que un par nuevo de Binance. Lo que solo existe como perpetuo (XAU, ETHW) cuenta como
    // cripto. Al final va lo que repite algo que ya salió: los pares en otra moneda (BTCEUR) y los
    // perpetuos de lo que tiene par al contado.
    const rows = [...out.values()], turn = {}, lead = {};
    for (const r of rows) {
      const solo = r.g === 3 && !spotSet.has(rawOf(r.id)) && !spotSet.has(`${short(r.id)}USDT`);
      r.own = r.tier && r.fav ? 0 : 1;
      r.ord = !r.tier ? r.g : r.g < 2 || solo ? 0 : r.g - 1;
      r.side = r.tier && r.g === 1 ? 1 : 0;
    }
    rows.sort((a, b) => a.tier - b.tier || a.own - b.own || a.ord - b.ord || a.side - b.side || a.pop - b.pop);
    for (const r of rows) {
      const k = `${r.tier}${r.own}${r.ord}`;
      r.turn = turn[k + r.side] = (turn[k + r.side] || 0) + 1;
      if (r.turn === 1 && !(lead[k] && lead[k].pop <= r.pop)) lead[k] = r;
    }
    const first = (r) => (lead[`${r.tier}${r.own}${r.ord}`].side === r.side ? 0 : 1);
    rows.sort((a, b) => a.tier - b.tier || a.own - b.own || a.ord - b.ord || a.turn - b.turn || first(a) - first(b));
    return rows.slice(0, SUG_MAX);
  }

  let sug = null; // la lista abierta: { inp, pick, rows, i, moved, timer }
  function paint(s) { // pinta lo que coincide con lo escrito; el renglón elegido con las flechas se conserva si sigue ahí
    const on = s.moved && s.rows[s.i] ? s.rows[s.i].id : null;
    s.rows = rank(s.inp.value);
    s.i = on ? s.rows.findIndex((r) => r.id === on) : 0;
    if (s.i < 0) { s.i = 0; s.moved = false; }
    sugEl.replaceChildren(...s.rows.map((r, i) => {
      const e = mk('div', 'sg'), tk = e.appendChild(mk('span', 'tk')), t = short(r.id);
      e.id = `sg${i}`; e.dataset.s = r.id; e.setAttribute('role', 'option'); e.title = [r.id, r.name].filter(Boolean).join(' · ');
      tk.append(mk('b', '', t.slice(0, r.hl)), t.slice(r.hl));
      e.append(mk('span', 'nm', r.name), mk('span', 'tg', tr(r.tag || 'Bolsa')));
      if (r.fav) e.append(mk('span', 'st', '★'));
      return e;
    }));
    sugEl.hidden = !s.rows.length;
    sugMark(s, s.i); sugPlace(s); syncBack();
  }
  function sugMark(s, i) { // i es el renglón que abre Enter
    if (sugEl.children[s.i]) sugEl.children[s.i].classList.remove('on');
    s.i = i;
    const e = sugEl.children[i];
    s.inp.setAttribute('aria-expanded', !!e);
    if (!e) { s.inp.removeAttribute('aria-activedescendant'); return; }
    e.classList.add('on'); e.scrollIntoView({ block: 'nearest' });
    s.inp.setAttribute('aria-activedescendant', e.id);
  }
  // Debajo del campo, o encima si abajo no cabe; en pantalla angosta, a todo el ancho; nunca bajo el
  // teclado del teléfono. Con el teléfono apaisado y el teclado afuera no cabe ni abajo ni arriba:
  // va al lado del campo, de arriba abajo de lo que se ve y con renglones más bajos.
  function sugPlace(s) {
    if (sugEl.hidden) return;
    // Lo que se ve con el teclado afuera es visualViewport: de y0 a y1, en coordenadas de la página.
    const r = s.inp.getBoundingClientRect(), vv = window.visualViewport, y0 = vv ? vv.offsetTop : 0, y1 = vv ? y0 + vv.height : innerHeight, st = sugEl.style;
    const below = y1 - r.bottom - 10, above = r.top - y0 - 10, beside = Math.max(below, above) < 96, up = !beside && below < 150 && above > below;
    const right = innerWidth - r.right >= r.left; // al lado: del costado donde hay más pantalla
    const w = beside ? Math.min(360, (right ? innerWidth - r.right : r.left) - 12) : narrow.matches ? innerWidth - 12 : Math.min(360, innerWidth - 12);
    sugEl.classList.toggle('low', beside);
    st.width = `${w}px`; st.left = `${Math.max(6, Math.min(beside ? (right ? r.right + 6 : r.left - 6 - w) : r.left, innerWidth - w - 6))}px`;
    st.maxHeight = `${beside ? y1 - y0 - 8 : Math.max(88, up ? above : below)}px`;
    st.top = beside ? `${y0 + 4}px` : up ? 'auto' : `${r.bottom + 4}px`; st.bottom = up ? `${innerHeight - r.top + 4}px` : 'auto';
  }
  function sugHide() {
    if (!sug) return;
    clearTimeout(sug.timer);
    sug.inp.setAttribute('aria-expanded', 'false'); sug.inp.removeAttribute('aria-activedescendant');
    sug = null; sugEl.hidden = true; sugEl.replaceChildren(); syncBack();
  }
  // Le pone la lista a un campo de símbolo. pick(símbolo, enPestañaNueva): qué hacer con el que se elige con un clic.
  function suggest(inp, pick) {
    for (const [k, v] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-controls', 'sug'], ['aria-expanded', 'false']]) inp.setAttribute(k, v);
    inp.addEventListener('focus', () => loadCat());
    inp.addEventListener('blur', () => { if (sug && sug.inp === inp) sugHide(); });
    inp.addEventListener('input', () => {
      loadCat();
      if (!sug || sug.inp !== inp) { sugHide(); sug = { inp, pick, rows: [], i: 0, moved: false, timer: 0 }; }
      const s = sug;
      s.moved = false; paint(s);
      // La bolsa, cuando se deja de teclear un instante. Si no contesta (el servidor atiende de a
      // dos búsquedas) y lo escrito sigue igual, un segundo intento.
      const look = (v, again) => ask(v).then(() => {
        if (sug !== s) return;
        paint(s);
        if (again && inp.value === v && !known(v)) s.timer = setTimeout(() => look(v, false), 900);
      });
      clearTimeout(s.timer);
      s.timer = setTimeout(() => look(inp.value, true), 150);
    });
    inp.addEventListener('keydown', (e) => {
      const s = sug && sug.inp === inp ? sug : null, d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (e.key === 'Escape') { e.preventDefault(); sugHide(); return; } // sin esto, un campo de búsqueda queda vacío tras Esc
      if (!s || !d || !s.rows.length) return;
      e.preventDefault(); // la flecha no mueve el cursor del texto
      sugMark(s, (s.i + d + s.rows.length) % s.rows.length); s.moved = true;
    });
  }
  function take(e, inTab) { // un clic (o un toque) sobre un renglón
    const it = e.target.closest('.sg'), s = sug;
    if (!it || !s) return;
    sugHide(); s.pick(it.dataset.s, inTab);
  }
  sugEl.addEventListener('mousedown', (e) => e.preventDefault()); // el clic no le quita el cursor al campo (ni cierra la lista antes de tiempo)
  sugEl.addEventListener('click', (e) => take(e, e.ctrlKey || e.metaKey));
  sugEl.addEventListener('auxclick', (e) => { if (e.button === 1) take(e, true); }); // botón del medio: en una pestaña nueva, como en la lista
  for (const t of ['resize', 'scroll']) (window.visualViewport || window).addEventListener(t, () => { if (sug) sugPlace(sug); }); // sale o se va el teclado del teléfono
  suggest(symIn, (id, inTab) => { symIn.blur(); if (inTab) openTab(id); else if (id !== cfg.symbol) load(id, cfg.interval); });
  if (!cat.spot.length) setTimeout(loadCat, 3000); // la primera vez no se espera a que alguien escriba

  // ---------- Lista de seguimiento ----------
  // cfg.lists = [{ name, open, items: [símbolo…] }]. Un símbolo vive en una sola sección.
  const listsEl = $('lists'), narrow = matchMedia('(max-width: 760px)');
  // Nombre y grupo de lo que trae el menú Acciones. La página ya puede estar en inglés: el grupo se
  // guarda en español (es el nombre de la sección donde cae con ☆) y el nombre en español sirve
  // también para buscar (NAMES_ES).
  const NAMES = {}, GROUP = {}, NAMES_ES = {};
  for (const o of $('mkt').options) {
    if (!o.value) continue;
    NAMES[o.value] = o.textContent.split(' · ')[1]; GROUP[o.value] = I18N.orig(o.parentElement.label);
    const es = I18N.orig(o.textContent).split(' · ')[1];
    if (es !== NAMES[o.value]) NAMES_ES[o.value] = es;
  }
  const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  function inList(id) { return cfg.lists.some((l) => l.items.includes(id)); }
  function dropFromLists(id) { for (const l of cfg.lists) { const j = l.items.indexOf(id); if (j >= 0) l.items.splice(j, 1); } }
  function homeSection(id) { // dónde cae un símbolo nuevo al marcarlo con ☆
    const want = GROUP[id] || (id[0] === '$' || id.endsWith('.P') ? 'Acciones' : 'Cripto');
    let l = cfg.lists.find((x) => sameName(x.name, want) || sameName(x.name, tr(want))); // la sección en español o en el idioma de ahora
    if (!l && !GROUP[id]) l = cfg.lists[0];
    if (!l) cfg.lists.push(l = { name: tr(want), open: true, items: [] }); // p. ej. la primera divisa crea "Divisas"
    return l;
  }
  for (const k of Object.keys(cfg.names)) if (!inList(k) && !cfg.tabs.some((t) => t.s === k)) delete cfg.names[k]; // al abrir y no al quitar, que puede deshacerse
  function commitLists() {
    save(); keep(); syncBar();
  }

  function act(name, text, title) { const b = mk('button', '', text); b.type = 'button'; b.dataset.act = name; b.title = title; return b; }
  function renderSide() {
    if (sug && sug.inp !== symIn) sugHide(); // el campo en línea que tuviera sugerencias desaparece al repintar
    if ($('side').hidden) return;
    listsEl.replaceChildren(...cfg.lists.map((l, i) => {
      const sec = mk('section', 'sec'); sec.dataset.i = i;
      const hd = sec.appendChild(mk('div', 'hd')); hd.draggable = true;
      hd.append(mk('span', 'car', l.open ? '▾' : '▸'), mk('span', 'nm', l.name),
        act('add', '+', tr('Agregar un símbolo a esta sección')), act('ren', '✎', tr('Cambiar el nombre')), act('del', '×', tr('Borrar la sección')));
      if (l.open) for (const id of l.items) {
        const it = sec.appendChild(mk('div', id === cfg.symbol ? 'it on' : 'it'));
        it.draggable = true; it.dataset.s = id; it.title = id;
        it.append(mk('span', 'tk', short(id)), mk('span', 'nm', NAMES[id] || cfg.names[id] || ''), act('rm', '×', tr('Quitar de la lista')));
      }
      return sec;
    }));
  }

  // Campo de texto en línea (agregar símbolo, nombrar sección). done(texto) o done(null) si se cancela.
  function inlineInput(host, value, hint, onBlurKeep, done) {
    const inp = mk('input', 'inl'); inp.value = value; inp.placeholder = hint; inp.spellcheck = false; inp.autocomplete = 'off';
    inp.autocapitalize = 'characters'; inp.enterKeyHint = 'done'; // el teclado del teléfono, en mayúsculas y con "Listo"
    let fin = false;
    const end = (v) => { if (!fin) { fin = true; done(v); } };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') end(inp.value.trim());
      else if (e.key === 'Escape') { e.stopPropagation(); end(null); }
    });
    inp.addEventListener('blur', () => end(onBlurKeep ? inp.value.trim() : null));
    host.appendChild(inp); inp.focus(); inp.select();
    return inp;
  }
  function askSymbol(l) { // se escribe un símbolo (o se elige de las sugerencias), se abre y queda en la sección l
    l.open = true; renderSide();
    const sec = listsEl.children[cfg.lists.indexOf(l)];
    const keep = async (opening) => {
      renderSide();
      const id = await opening;
      if (!id || !cfg.lists.includes(l)) return;
      if (!l.items.includes(id)) { dropFromLists(id); l.items.push(id); }
      commitLists();
    };
    const inp = inlineInput(sec, '', tr('símbolo o nombre'), false, (text) => keep(text && openTyped(text)));
    inp.type = 'search'; // como el campo de la barra: sin la barra de autocompletar de Chrome sobre el teclado
    suggest(inp, (id) => keep(openId(id)));
  }
  function askName(l) {
    renderSide();
    const hd = listsEl.children[cfg.lists.indexOf(l)].firstChild;
    hd.draggable = false; hd.querySelector('.nm').hidden = true;
    for (const b of hd.querySelectorAll('button')) b.hidden = true;
    inlineInput(hd, l.name, tr('nombre'), true, (text) => { if (text) l.name = text.slice(0, 40); commitLists(); });
  }
  $('secAdd').addEventListener('click', () => {
    const l = { name: tr('Nueva'), open: true, items: [] };
    cfg.lists.push(l); save(); askName(l);
    listsEl.lastChild.scrollIntoView({ block: 'nearest' });
  });

  listsEl.addEventListener('click', (e) => {
    const sec = e.target.closest('.sec');
    if (held) { held = false; return; } // ese toque abrió el menú
    if (!sec || !sec.isConnected || e.target.tagName === 'INPUT') return;
    const l = cfg.lists[+sec.dataset.i], it = e.target.closest('.it'), b = e.target;
    if (!l) return;
    switch (b.dataset.act) {
      case 'rm': dropFromLists(it.dataset.s); commitLists(); toast(tr('{sym} salió de la lista.', { sym: short(it.dataset.s) }), undoBtn); return;
      case 'add': askSymbol(l); return;
      case 'ren': askName(l); return;
      case 'del':
        if (l.items.length && !b.classList.contains('sure')) { // con símbolos adentro pide un segundo clic
          b.classList.add('sure'); b.textContent = tr('¿borrar?');
          setTimeout(() => { b.classList.remove('sure'); b.textContent = '×'; }, 3000);
          return;
        }
        cfg.lists.splice(cfg.lists.indexOf(l), 1); commitLists(); toast(tr('Sección «{name}» borrada.', { name: l.name }), undoBtn); return;
    }
    if (it) pick(it.dataset.s, e.ctrlKey || e.metaKey);
    else if (e.target.closest('.hd')) { l.open = !l.open; commitLists(); }
  });
  function pick(s, inTab) { // abre un símbolo de la lista: en la pestaña que se ve o en una nueva
    if (narrow.matches) { cfg.side = false; save(); syncBar(); } // en el teléfono la lista tapa la gráfica
    if (inTab) openTab(s); else if (s !== cfg.symbol) load(s, cfg.interval);
  }
  // Como en el navegador: clic derecho (o dejar el dedo) ofrece abrirlo en una pestaña nueva, y el
  // botón del medio o Ctrl + clic lo abren ahí de una vez.
  const menuEl = $('menu');
  let menuFor = null;
  function hideMenu() {
    if (menuFor) menuFor.classList.remove('ctx');
    menuEl.hidden = true; menuFor = null;
  }
  function closeMenu() { hideMenu(); syncBack(); }
  function openMenu(it, x, y, touch) {
    hideMenu();
    menuFor = it; it.classList.add('ctx');
    menuEl.hidden = false; syncBack();
    const w = menuEl.offsetWidth, h = menuEl.offsetHeight;
    if (touch) { x -= w / 2; y = y - h - 16 > 4 ? y - h - 16 : y + 24; } // con el dedo, encima de él y no debajo
    menuEl.style.left = `${Math.max(4, Math.min(x, innerWidth - w - 4))}px`;
    menuEl.style.top = `${Math.max(4, Math.min(y, innerHeight - h - 4))}px`;
  }
  listsEl.addEventListener('contextmenu', (e) => {
    const it = e.target.closest('.it');
    if (!it) return;
    e.preventDefault();
    if (menuFor !== it) openMenu(it, e.clientX, e.clientY, e.pointerType === 'touch');
  });
  // No todos los navegadores de teléfono avisan del dedo quieto con "contextmenu": se mide aquí. El
  // toque que abrió el menú no cuenta después como un clic sobre el símbolo.
  let hold = null, held = false;
  const dropHold = () => { if (hold) clearTimeout(hold.timer); hold = null; };
  listsEl.addEventListener('pointerdown', (e) => {
    dropHold(); held = false;
    const it = e.pointerType === 'touch' && e.isPrimary && e.target.tagName !== 'BUTTON' && e.target.closest('.it');
    if (!it) return;
    hold = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { hold = null; held = true; if (it.isConnected) openMenu(it, e.clientX, e.clientY, true); }, 500) };
  });
  listsEl.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) dropHold(); });
  for (const t of ['pointerup', 'pointercancel', 'dragstart', 'scroll']) listsEl.addEventListener(t, dropHold);
  menuEl.addEventListener('contextmenu', (e) => e.preventDefault());
  menuEl.addEventListener('click', (e) => {
    const s = menuFor && menuFor.dataset.s;
    closeMenu();
    if (s && e.target.closest('button')) pick(s, true);
  });
  let eat = false; // el clic que cierra el menú no hace nada más
  addEventListener('pointerdown', (e) => {
    const out = !menuEl.hidden && !menuEl.contains(e.target);
    eat = out && e.button === 0;
    if (out) closeMenu();
  }, true);
  addEventListener('click', (e) => { if (eat) { eat = false; e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener('blur', closeMenu); addEventListener('resize', closeMenu);
  listsEl.addEventListener('scroll', closeMenu);
  listsEl.addEventListener('mousedown', (e) => { if (e.button === 1 && e.target.closest('.it')) e.preventDefault(); }); // sin el desplazamiento automático del botón del medio
  listsEl.addEventListener('auxclick', (e) => {
    const it = e.button === 1 && e.target.closest('.it');
    if (it) { e.preventDefault(); pick(it.dataset.s, true); }
  });

  // Arrastrar: un símbolo a otra posición o sección; una sección (por su título) a otro lugar.
  let drag = null, mark = null;
  function setMark(el, cls) {
    if (mark && (mark.el !== el || mark.cls !== cls)) mark.el.classList.remove(mark.cls);
    mark = el ? { el, cls } : null;
    if (el) el.classList.add(cls);
  }
  function dropAt(e) { // → { l, el, before? } según lo que haya bajo el cursor
    const sec = drag && e.target.closest && e.target.closest('.sec');
    if (!sec) return null;
    const l = cfg.lists[+sec.dataset.i], it = !drag.sec && e.target.closest('.it');
    const el = it || sec;
    if (!it && !drag.sec) return { l, el, cls: 'dropIn' }; // símbolo sobre un título: al final de la sección
    const r = el.getBoundingClientRect(), before = e.clientY < r.top + r.height / 2;
    return { l, el, before, cls: before ? 'dropB' : 'dropA' };
  }
  listsEl.addEventListener('dragstart', (e) => {
    const sec = e.target.closest('.sec'), it = e.target.closest('.it');
    if (!sec || e.target.tagName === 'INPUT') return;
    drag = it ? { s: it.dataset.s } : { sec: cfg.lists[+sec.dataset.i] };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', it ? it.dataset.s : drag.sec.name);
  });
  listsEl.addEventListener('dragover', (e) => {
    const t = dropAt(e);
    if (!t) { setMark(null); return; }
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    setMark(t.el, t.cls);
  });
  listsEl.addEventListener('dragleave', (e) => { if (!listsEl.contains(e.relatedTarget)) setMark(null); });
  listsEl.addEventListener('dragend', () => { drag = null; setMark(null); });
  listsEl.addEventListener('drop', (e) => {
    const t = dropAt(e), d = drag;
    drag = null; setMark(null);
    if (!t) return;
    e.preventDefault();
    if (d.sec) {
      if (t.l === d.sec) return;
      cfg.lists.splice(cfg.lists.indexOf(d.sec), 1);
      cfg.lists.splice(cfg.lists.indexOf(t.l) + (t.before ? 0 : 1), 0, d.sec);
    } else {
      const ref = t.el.dataset.s;
      if (ref === d.s) return;
      dropFromLists(d.s);
      if (ref) t.l.items.splice(t.l.items.indexOf(ref) + (t.before ? 0 : 1), 0, d.s); else t.l.items.push(d.s);
      t.l.open = true;
    }
    commitLists();
  });

  // ---------- Pestañas ----------
  // Como en el navegador, pero con una sola gráfica: cada pestaña es un símbolo con su temporalidad
  // (cfg.tabs) y solo la que se ve (cfg.tab) recibe datos. Al salir de una se guardan en memoria
  // sus velas y su encuadre; al volver se muestran de inmediato y se trae lo que cambió entretanto.
  const tabList = $('tabList'), snaps = new WeakMap(); // pestaña → lo que tenía en pantalla
  function syncTabs() {
    while (tabList.children.length < cfg.tabs.length) {
      const e = tabList.appendChild(mk('div', 'tab')); e.draggable = true; e.setAttribute('role', 'tab');
      e.append(mk('span', 'tk'), mk('span', 'iv'), act('x', '×', tr('Cerrar la pestaña (Alt+W)')));
    }
    while (tabList.children.length > cfg.tabs.length) tabList.lastChild.remove();
    cfg.tabs.forEach((t, i) => {
      const e = tabList.children[i];
      e.dataset.i = i; e.classList.toggle('on', i === cfg.tab); e.setAttribute('aria-selected', i === cfg.tab);
      e.children[0].textContent = short(t.s); e.children[1].textContent = ivLabel(t.iv);
      e.title = [t.s, NAMES[t.s] || cfg.names[t.s]].filter(Boolean).join(' · ');
    });
    tabList.classList.toggle('one', cfg.tabs.length < 2); // la única pestaña no se cierra
  }
  function stash() { // guarda lo que la pestaña que se ve tiene en pantalla
    const t = cfg.tabs[cfg.tab];
    if (!D.ms.length) { snaps.delete(t); return; }
    snaps.set(t, {
      D: { ...D }, meta, precision, noMore, aggTail, osc: cfg.osc, range: chart.timeScale().getVisibleLogicalRange(),
      // de cada panel, la escala de precio si se movió a mano (null = automática)
      scales: panes.map((_, i) => { const ps = chart.priceScale('right', i); return ps.options().autoScale ? null : ps.getVisibleRange(); }),
    });
  }
  function enter() { // pone en pantalla la pestaña cfg.tab
    const t = cfg.tabs[cfg.tab], snap = snaps.get(t);
    snaps.delete(t);
    cfg.symbol = t.s; cfg.interval = t.iv; save(true);
    loadSeq++; closeWs(); hoverTime = null; // lo que venía en camino era de otra pestaña
    swapping = true;
    try {
      for (const k in D) D[k] = snap ? snap.D[k] : [];
      meta = snap ? snap.meta : null;
      aggTail = snap ? snap.aggTail : []; sealed = false; dataAt = Date.now(); restAt = 0;
      if (snap) { precision = snap.precision; noMore = snap.noMore; }
      present();
    } finally { swapping = false; }
    if (snap) {
      if (snap.range) chart.timeScale().setVisibleLogicalRange(snap.range);
      panes.forEach((_, i) => { // el de abajo pudo ocultarse o volver mientras tanto
        const ps = chart.priceScale('right', i), r = snap.scales[i];
        // En logarítmica la librería entrega el rango en precios pero lo espera ya convertido, con una
        // fórmula que no expone: ahí la escala vuelve en automático.
        if (r && (i ? snap.osc === cfg.osc : !cfg.log)) ps.setVisibleRange(r); else ps.setAutoScale(true);
      });
    } else { // primera vez en esta sesión: gráfica vacía con su nombre mientras llegan las velas
      for (const s of SERIES) s.setData([]);
      for (const g of LG) for (const x of g.children) x.textContent = '';
      lg.title.textContent = `${label(t.s)} · ${ivLabel(t.iv)}`;
      setTitle();
    }
    syncBar();
    tabList.children[cfg.tab].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (!snap) return load(t.s, t.iv);
    connect();
    setStatus('wait', tr('cargando')); // hasta que abra el stream o responda la bolsa
    if (marketOf(t.s).ws) resync(); else armPoll(0); // lo que pasó mientras no se veía
    return null;
  }
  function showTab(i) {
    if (i === cfg.tab || !cfg.tabs[i]) return;
    stash(); cfg.tab = i; enter();
  }
  function openTab(s, iv) { // pestaña nueva al final y a la vista, con la temporalidad de la que se estaba viendo → lo que devuelve load, o null
    if (cfg.tabs.length >= MAX_TABS) { toast(tr('Ya hay {n} pestañas abiertas: cierra alguna.', { n: MAX_TABS })); return null; }
    stash();
    cfg.tab = cfg.tabs.push({ s, iv: iv || cfg.interval }) - 1;
    return enter();
  }
  function closeTab(i) { // al cerrar la que se ve queda la de su derecha (o la última)
    if (cfg.tabs.length < 2 || !cfg.tabs[i]) return;
    const shown = i === cfg.tab, t = cfg.tabs[i];
    if (shown) stash(); // por si se deshace: vuelve como estaba
    cfg.tabs.splice(i, 1);
    if (i < cfg.tab || cfg.tab === cfg.tabs.length) cfg.tab--;
    if (shown) enter(); else { save(); syncTabs(); }
    toast(tr('Pestaña de {sym} cerrada.', { sym: short(t.s) }), () => {
      if (cfg.tabs.length >= MAX_TABS) { toast(tr('Ya hay {n} pestañas abiertas: cierra alguna.', { n: MAX_TABS })); return; }
      stash(); cfg.tab = Math.min(i, cfg.tabs.length); cfg.tabs.splice(cfg.tab, 0, t); enter();
    });
  }
  $('tabAdd').addEventListener('click', () => openTab(DEFAULTS.symbol));
  tabList.addEventListener('click', (e) => {
    const t = e.target.closest('.tab');
    if (t) (e.target.dataset.act === 'x' ? closeTab : showTab)(+t.dataset.i);
  });
  tabList.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
  tabList.addEventListener('auxclick', (e) => { // botón del medio: cerrar
    const t = e.button === 1 && e.target.closest('.tab');
    if (t) { e.preventDefault(); closeTab(+t.dataset.i); }
  });
  tabList.addEventListener('wheel', (e) => { if (!e.deltaX) tabList.scrollLeft += e.deltaY; }, { passive: true }); // la rueda recorre las pestañas
  // Arrastrar una pestaña la cambia de lugar.
  let tabDrag = null;
  const tabDrop = (e) => { // → [pestaña bajo el cursor, ¿cae antes de ella?]
    const t = tabDrag !== null && e.target.closest && e.target.closest('.tab');
    if (!t) return null;
    const r = t.getBoundingClientRect();
    return [t, e.clientX < r.left + r.width / 2];
  };
  tabList.addEventListener('dragstart', (e) => {
    const t = e.target.closest('.tab');
    if (!t) return;
    tabDrag = +t.dataset.i;
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', cfg.tabs[tabDrag].s);
  });
  tabList.addEventListener('dragover', (e) => {
    const d = tabDrop(e);
    if (!d) { setMark(null); return; }
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    setMark(d[0], d[1] ? 'dropL' : 'dropR');
  });
  tabList.addEventListener('dragleave', (e) => { if (!tabList.contains(e.relatedTarget)) setMark(null); });
  tabList.addEventListener('dragend', () => { tabDrag = null; setMark(null); });
  tabList.addEventListener('drop', (e) => {
    const d = tabDrop(e), from = tabDrag;
    tabDrag = null; setMark(null);
    if (!d) return;
    e.preventDefault();
    let to = +d[0].dataset.i + (d[1] ? 0 : 1);
    if (to > from) to--;
    if (to === from) return;
    const cur = cfg.tabs[cfg.tab];
    cfg.tabs.splice(to, 0, cfg.tabs.splice(from, 1)[0]);
    cfg.tab = cfg.tabs.indexOf(cur);
    save(); syncTabs();
  });

  // ---------- Dibujo ----------
  // Nueve herramientas. De dos puntos: "line" (línea de A a B), "rect" (rectángulo), "rule" (regla:
  // lo que hay de A a B), "ret" (retroceso de Fibonacci) y "phy" (sus extensiones). De uno: "hline"
  // (línea horizontal) y "text". En las de Fibonacci, como en TradingView, el nivel 0 queda en el
  // segundo punto y el 1 en el primero; los niveles son los de cfg.fib. cfg.draws = { símbolo:
  // [dibujo] }: cada punto guarda la hora real (segundos UTC) y el precio, así el dibujo se
  // mantiene al cambiar de temporalidad. Las opciones de cada dibujo están descritas en cleanDraw.
  // Y la posición larga o corta ("long", "short"): entrada, objetivo y stop, con lo que se gana o se
  // pierde en cada uno según el capital y el riesgo, y qué pasó después con las velas.
  const drawsOf = (s) => cfg.draws[s] || [];
  let tool = null;            // herramienta armada: el siguiente clic pone el primer punto
  let draft = null;           // dibujo a medio poner
  let draftSecond = false;    // al soltar queda puesto (ya va su segundo punto, o solo tiene uno)
  let sel = null, hov = null; // dibujo seleccionado y dibujo bajo el cursor
  let cfgFor = null;          // dibujo con las opciones abiertas
  let editing = null;         // texto recién puesto, mientras se escribe
  let shooting = false;       // se está pintando la imagen para compartir: las posiciones van sin montos ni cantidad
  let press = null;           // puntero abajo en el panel de precio: { x, y, h }
  let grab = null;            // arrastre de un dibujo: { d, part, o: cómo estaba, moved }
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const LABEL_X = 46; // los rótulos no se meten debajo de los botones de dibujo
  const meas = document.createElement('canvas').getContext('2d'); // mide textos fuera del pintado
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;

  function logicalOf(sec) { // índice de la vela que contiene esa hora; hacia atrás se extrapola y hacia adelante se cuenta como en "El futuro"
    const T = D.ms, n = T.length, ms = sec * 1000;
    if (ms >= T[n - 1]) return n - 1 + futCount(ms);
    if (ms < T[0]) return countIv(cfg.interval, T[0], ms);
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (T[m] <= ms) lo = m; else hi = m - 1; }
    return lo;
  }
  function secOf(i) {
    const T = D.ms, n = T.length;
    return (i < 0 ? addIv(cfg.interval, T[0], i) : i >= n ? futAt(i - n) : T[i]) / 1000;
  }
  function span(sec) { // duración legible: 45 min, 5 h 30 min, 12 d 4 h
    const m = Math.round(sec / 60), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60;
    return d ? `${d} d${h ? ` ${h} h` : ''}` : h ? `${h} h${mi ? ` ${mi} min` : ''}` : `${mi} min`;
  }
  // El dibujo en píxeles del panel de precio; null si no se ve en esta temporalidad o aún no hay
  // velas. hs = los puntos de donde se agarra y qué mueve cada uno.
  function geom(d) {
    if (!D.ms.length || (d.ivs && !d.ivs.includes(cfg.interval))) return null;
    const ts = chart.timeScale();
    const x1 = ts.logicalToCoordinate(logicalOf(d.t1)), x2 = ts.logicalToCoordinate(logicalOf(d.t2));
    const y1 = candleS.priceToCoordinate(d.p1), y2 = candleS.priceToCoordinate(d.p2);
    if (x1 === null || x2 === null || y1 === null || y2 === null) return null;
    const { width: w, height: h } = chart.paneSize(0), g = { x1, y1, x2, y2, w };
    g.hs = [{ x: x1, y: y1, part: 'p1' }, { x: x2, y: y2, part: 'p2' }];
    if (d.k === 'line') { // el trazo va de a (izquierda) a b; extendido, sigue con la misma pendiente hasta el borde
      [g.ax, g.ay, g.bx, g.by] = x1 <= x2 ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
      if (d.ext && g.bx > g.ax && g.bx < w) { g.by += (g.by - g.ay) / (g.bx - g.ax) * (w - g.bx); g.bx = w; }
      return g;
    }
    if (d.k === 'hline') { g.hs = [{ x: Math.round(w / 2), y: y1, part: 'body' }]; return g; } // de borde a borde
    if (d.k === 'text') { // empieza en el punto, centrado en su altura
      meas.font = `${d.size}px ${FONT}`;
      g.hs = []; g.xa = x1; g.xb = x1 + meas.measureText(d.text).width; g.ya = y1 - d.size * 0.7; g.yb = y1 + d.size * 0.7;
      return g;
    }
    if (POS[d.k]) return posGeom(d, g, h);
    g.xa = Math.min(x1, x2); g.ya = Math.min(y1, y2); g.yb = Math.max(y1, y2);
    if (d.k === 'rect') { g.xb = Math.max(x1, x2, d.ext ? w : 0); return g; }
    if (d.k === 'rule') { // de A a B: cuánto cambia el precio, en cuántas velas y en cuánto tiempo
      g.xb = Math.max(x1, x2);
      const dp = d.p2 - d.p1, sg = dp > 0 ? '+' : dp < 0 ? '−' : '', bars = Math.abs(logicalOf(d.t2) - logicalOf(d.t1));
      g.up = dp >= 0;
      g.txt = [`${sg}${fmt(Math.abs(dp), precision)}${d.p1 > 0 ? ` (${sg}${fmt(Math.abs(dp) / d.p1 * 100, 2)} %)` : ''}`];
      if (bars) g.txt.push(`${tr(bars > 1 ? '{n} velas' : '{n} vela', { n: bars })} · ${span(Math.abs(d.t2 - d.t1))}`);
      meas.font = `11px ${FONT}`;
      const bw = Math.ceil(Math.max(...g.txt.map((t) => meas.measureText(t).width))) + 12, bh = g.txt.length * 14 + 6;
      // El rótulo va del lado hacia donde se midió (arriba si sube), sin salirse del panel.
      g.box = {
        x: Math.round(Math.max(Math.min(LABEL_X, w - bw - 2), Math.min((x1 + x2) / 2 - bw / 2, w - bw - 2))),
        y: Math.round(Math.max(2, Math.min(g.up ? g.ya - bh - 6 : g.yb + 6, h - bh - 2))), w: bw, h: bh,
      };
      return g;
    }
    g.xb = Math.max(x1, x2, g.xa + 24, d.ext ? w : 0); // Fibonacci: los niveles van de A a B (o hasta el borde); nunca tan cortos que no se vean
    g.lv = [];
    for (const L of cfg.fib[d.k]) {
      if (!L.on) continue;
      const price = d.p2 + L.v * (d.p1 - d.p2), y = candleS.priceToCoordinate(price);
      if (y !== null && y === y) g.lv.push({ y, price, v: L.v, color: L.color });
    }
    return g;
  }
  // ---- Posición larga o corta ----
  const pct = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmt(Math.abs(x), 2)} %`;
  const money = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmt(Math.abs(x), 2)}`;
  const qtyTxt = (q) => (q >= 1000 ? fmt(q, 0) : q >= 1 ? fmt(q, 2) : String(+q.toPrecision(3)));
  function posCalc(d) { // las cuentas de la posición, sin píxeles
    const long = d.k === 'long', e = d.p1, risk = Math.abs(e - d.sl), loss = d.acct * d.risk / 100;
    const qty = risk ? loss / risk : 0;
    const gain = (p) => (long ? p - e : e - p); // por unidad, a ese precio
    return { long, e, qty, loss, rr: risk ? Math.abs(d.p2 - e) / risk : 0, gain, pctAt: (p) => gain(p) / e * 100, amtAt: (p) => gain(p) * qty };
  }
  // Qué pasó con la posición hasta su final (o hasta ahora). Primero, en qué vela entró (in): aquella
  // donde se puso, si el precio pasó por la entrada, o la primera que la toque después; mientras tanto
  // no hay posición. Luego, la primera vela que toca el objetivo o el stop la cierra. Lo que las velas
  // no alcanzan a decir no se afirma: null, y la posición se ve sin ese renglón.
  function posOutcome(d) {
    const n = D.ms.length, long = d.k === 'long', e = d.p1, i1 = logicalOf(d.t1), i2 = logicalOf(d.t2);
    if (i1 > n - 1 || i1 < 0) return null; // empieza en el futuro, o antes de la historia cargada
    const end = Math.min(i2, n - 1), touches = (i) => D.l[i] <= e && D.h[i] >= e, jumps = (i) => (D.c[i - 1] - e) * (D.o[i] - e) <= 0; // jumps: abrió al otro lado de la entrada, o en ella
    const follow = (j) => { // desde que entró en la vela j
      for (let i = j === i1 ? j + 1 : j; i <= end; i++) {
        let tp = long ? D.h[i] >= d.p2 : D.l[i] <= d.p2, sl = long ? D.l[i] <= d.sl : D.h[i] >= d.sl;
        if (tp && sl) return { k: 'both', i, p: d.sl, in: j }; // no se sabe cuál fue primero
        // La vela en que entra: lo que queda del lado de donde venía el precio pudo tocarse antes de
        // entrar, así que solo cuenta si la vela cerró más allá. Si abrió saltándose la entrada, toda
        // ella vino después.
        if (i === j && !jumps(i)) {
          const from = Math.sign(D.o[i] - e);
          if (Math.sign(d.p2 - e) === from) tp = tp && (long ? D.c[i] >= d.p2 : D.c[i] <= d.p2);
          if (Math.sign(d.sl - e) === from) sl = sl && (long ? D.c[i] <= d.sl : D.c[i] >= d.sl);
        }
        if (tp) return { k: 'tp', i, p: d.p2, in: j };
        if (sl) return { k: 'sl', i, p: d.sl, in: j };
      }
      return { k: i2 > n - 1 ? 'open' : 'end', i: end, p: D.c[end], in: j };
    };
    const later = () => { // si no entró en la vela donde se puso
      for (let j = i1 + 1; j <= end; j++) if (touches(j) || jumps(j)) return follow(j);
      return { k: 'none', i: end, late: i2 <= n - 1 };
    };
    if (!touches(i1)) return later();
    const now = follow(i1);
    if (D.ms[i1] >= d.t1 * 1000) return now;
    // Vista en una temporalidad más larga, esa vela empezó antes de poner la posición y pudo pasar por
    // la entrada antes: solo se dice lo que resulta igual haya entrado ahí o después.
    const alt = later();
    return alt.k === now.k && alt.i === now.i ? now : null;
  }
  function posGeom(d, g, h) {
    const ys = candleS.priceToCoordinate(d.sl);
    if (ys === null) return null;
    const w = g.w, c = posCalc(d), out = posOutcome(d);
    g.xa = Math.min(g.x1, g.x2); g.xb = Math.max(g.x1, g.x2, g.xa + 24); g.ye = g.y1; g.yt = g.y2; g.ys = ys;
    g.hs = [{ x: g.xa, y: g.yt, part: 'tp' }, { x: g.xa, y: g.ys, part: 'sl' }, { x: g.xb, y: g.ye, part: 'end' }, { x: g.xa, y: g.ye, part: 'p1' }];
    meas.font = `11px ${FONT}`;
    const box = (lines, cx, yOf, bg, fg) => {
      const bw = Math.ceil(Math.max(...lines.map((t) => meas.measureText(t).width))) + 12, bh = lines.length * 14 + 6;
      return {
        lines, bg, fg, w: bw, h: bh,
        x: Math.round(Math.max(Math.min(LABEL_X, w - bw - 2), Math.min(cx - bw / 2, w - bw - 2))),
        y: Math.round(Math.max(2, Math.min(yOf(bh), h - bh - 2))),
      };
    };
    const cx = (g.xa + g.xb) / 2, tpUp = g.yt < g.ye;
    const lines = shooting ? [`${tr(c.long ? 'Largo' : 'Corto')} · R/R ${fmt(c.rr, 2)}`, `${tr('Entrada')} ${fmt(d.p1, precision)}`]
      : [`${tr(c.long ? 'Largo' : 'Corto')} · R/R ${fmt(c.rr, 2)}`, tr('Cant. {q} · {v}', { q: qtyTxt(c.qty), v: fmt(c.qty * c.e, 2) }) + (c.qty * c.e > d.acct * 1.005 ? ` (×${fmt(c.qty * c.e / d.acct, 1)})` : '')];
    const fg = ['#c9d1dc', '#8b95a5'];
    if (out && out.k === 'none') { lines.push(tr(out.late ? 'No entró' : 'Sin entrar todavía')); fg.push('#8b95a5'); }
    else if (out) {
      const pc = c.pctAt(out.p), am = c.amtAt(out.p);
      lines.push(out.k === 'tp' ? tr('Objetivo alcanzado · {p}', { p: pct(pc) }) : out.k === 'sl' ? tr('Stop tocado · {p}', { p: pct(pc) })
        : out.k === 'both' ? tr('Objetivo y stop en la misma vela') : `${tr(out.k === 'open' ? 'Abierta' : 'Terminó sin tocar')} · ${pct(pc)}${shooting ? '' : ` · ${money(am)}`}`);
      fg.push(out.k === 'both' ? '#c9d1dc' : pc >= 0 ? COL.up : COL.down);
      const xo = chart.timeScale().logicalToCoordinate(out.i), yo = candleS.priceToCoordinate(out.p);
      const xi = out.in > logicalOf(d.t1) ? chart.timeScale().logicalToCoordinate(out.in) : g.xa; // el trazo sale de donde entró
      if (out.i > logicalOf(d.t1) && xo !== null && yo !== null && xi !== null) g.path = { x0: xi, x: xo, y: yo, col: fg[2] };
    }
    g.boxes = [
      box([shooting ? `${tr('Objetivo')} ${fmt(d.p2, precision)} · ${pct(c.pctAt(d.p2))}` : tr('Objetivo {p} · {pct} · {amt}', { p: fmt(d.p2, precision), pct: pct(c.pctAt(d.p2)), amt: money(c.amtAt(d.p2)) })], cx, (bh) => (tpUp ? g.yt - bh - 4 : g.yt + 4), COL.up, ['#0d1117']),
      box([`Stop ${fmt(d.sl, precision)} · ${pct(c.pctAt(d.sl))}${shooting ? '' : ` · ${money(c.amtAt(d.sl))}`}`], cx, (bh) => (tpUp ? g.ys + 4 : g.ys - bh - 4), COL.down, ['#0d1117']),
      box(lines, cx, (bh) => (tpUp ? g.ye - bh - 7 : g.ye + 7), 'rgba(30, 39, 51, .92)', fg), // junto a la entrada, del lado del objetivo: las asas quedan a la vista
    ];
    return g;
  }
  function posAt(k, p, e) { // una posición nueva con la entrada en el puntero: objetivo al doble de distancia que el stop
    const a = anchor(p, e), { width: w, height: h } = chart.paneSize(0), ye = candleS.priceToCoordinate(a.p);
    const dir = k === 'long' ? -1 : 1, r = Math.max(16, h * 0.06), i1 = logicalOf(a.t);
    const i2 = Math.max(i1 + 3, Math.round(chart.timeScale().coordinateToLogical(Math.min(p.x + w * 0.35, w - 8))));
    const px = (y) => { const v = candleS.coordinateToPrice(y); return v > 0 ? v : a.p / 2; };
    return { t1: a.t, t2: secOf(i2), p1: a.p, p2: px(ye + dir * 2 * r), sl: px(ye - dir * r) };
  }
  function posDrag(d, part, p, e) { // un asa de la posición; el objetivo y el stop nunca cruzan la entrada
    const a = anchor(p, e), long = d.k === 'long', tk = 10 ** -precision;
    if (part === 'end') d.t2 = secOf(Math.max(logicalOf(d.t1) + 1, Math.round(chart.timeScale().coordinateToLogical(p.x))));
    else if (part === 'tp') d.p2 = long ? Math.max(a.p, d.p1 + tk) : Math.min(a.p, d.p1 - tk);
    else if (part === 'sl') d.sl = long ? Math.min(a.p, d.p1 - tk) : Math.max(a.p, d.p1 + tk);
    else {
      const lo = long ? d.sl : d.p2, hi = long ? d.p2 : d.sl;
      d.p1 = Math.min(Math.max(a.p, lo + tk), hi - tk);
      d.t1 = secOf(Math.min(logicalOf(a.t), logicalOf(d.t2) - 1));
    }
  }

  function segDist(x, y, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy;
    const u = len ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len)) : 0;
    return Math.hypot(x - x1 - u * dx, y - y1 - u * dy);
  }
  const inBox = (x, y, xa, ya, xb, yb, m) => x >= xa - m && x <= xb + m && y >= ya - m && y <= yb + m;
  function onStroke(d, g, x, y, tol) { // ¿el punto cae sobre el trazo del dibujo?
    switch (d.k) {
      case 'line': return segDist(x, y, g.ax, g.ay, g.bx, g.by) <= tol + d.w / 2;
      case 'hline': return Math.abs(y - g.y1) <= tol + d.w / 2;
      case 'text': return inBox(x, y, g.xa, g.ya, g.xb, g.yb, tol / 2);
      case 'long': case 'short': // toda la caja y sus rótulos
        return g.boxes.some((B) => inBox(x, y, B.x, B.y, B.x + B.w, B.y + B.h, 0))
          || inBox(x, y, g.xa, Math.min(g.yt, g.ys), g.xb, Math.max(g.yt, g.ys), tol / 2);
      case 'rect': case 'rule': // solo el borde (y el rótulo de la regla): por dentro se sigue arrastrando la gráfica
        if (g.box && inBox(x, y, g.box.x, g.box.y, g.box.x + g.box.w, g.box.y + g.box.h, 0)) return true;
        return inBox(x, y, g.xa, g.ya, g.xb, g.yb, tol) && !inBox(x, y, g.xa, g.ya, g.xb, g.yb, -tol);
      default: // Fibonacci: sus niveles y, si se ve, la línea entre los dos puntos
        return (x >= g.xa - tol && x <= g.xb + tol && g.lv.some((L) => Math.abs(y - L.y) <= tol))
          || (d.guide && segDist(x, y, g.x1, g.y1, g.x2, g.y2) <= tol);
    }
  }
  function hit(x, y, type) { // → { d, part: 'p1' | 'p2' | 'body' } del dibujo que hay en ese punto
    const tol = type === 'touch' ? 14 : 6, rad = type === 'touch' ? 18 : 9;
    const list = drawsOf(cfg.symbol);
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i], g = geom(d);
      if (!g) continue;
      // el asa más cercana, no la primera de la lista: con el stop a pocos píxeles de la entrada, el
      // dedo sobre la entrada tomaba el stop y lo pegaba a ella
      let h = null, best = rad;
      for (const q of g.hs) { const dist = Math.hypot(x - q.x, y - q.y); if (dist <= best) { best = dist; h = q; } }
      if (h) return { d, part: h.part };
      if (onStroke(d, g, x, y, tol)) return { d, part: 'body' };
    }
    return null;
  }

  const crisp = (v, w) => Math.round(v) + (w % 2 ? 0.5 : 0); // una línea recta cae en píxeles enteros
  function halo(ctx, text, x, y, color) { // texto con borde del color del fondo, para leerlo sobre las velas
    ctx.lineWidth = 3; ctx.strokeStyle = '#0d1117'; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function arrow(ctx, x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    if (len > 10) {
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len, s = 5;
      ctx.moveTo(x2 - s * (ux - uy), y2 - s * (uy + ux)); ctx.lineTo(x2, y2); ctx.lineTo(x2 - s * (ux + uy), y2 - s * (uy - ux));
    }
    ctx.stroke();
  }
  function paintFib(ctx, d, g, hot) {
    if (d.guide) {
      ctx.lineWidth = 1; ctx.strokeStyle = hot ? '#aab3c0' : '#5c6675'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (d.shade && g.lv.length > 1) { // la zona entre el primer nivel y el último, apenas teñida del azul de la interfaz
      const ys = g.lv.map((L) => Math.round(L.y)), top = Math.min(...ys);
      ctx.fillStyle = 'rgba(74, 163, 255, 0.09)'; ctx.fillRect(g.xa, top, g.xb - g.xa, Math.max(...ys) - top);
    }
    ctx.lineWidth = d === sel ? 2 : 1;
    for (const L of g.lv) {
      const y = Math.round(L.y) + 0.5;
      ctx.strokeStyle = L.color; ctx.beginPath(); ctx.moveTo(g.xa, y); ctx.lineTo(g.xb, y); ctx.stroke();
    }
    if (!d.lab || g.xb <= 0 || g.xa >= g.w) return;
    // Etiquetas, encima de todas las líneas: sobre la suya, al comienzo (o pegadas al borde
    // izquierdo mientras la línea siga en pantalla). Con niveles muy juntos se reparten hacia
    // arriba y hacia abajo, en el mismo orden, para no montarse.
    const tx = (g.xb > LABEL_X + 60 ? Math.max(g.xa, LABEL_X) : g.xa) + 4;
    const rows = [...g.lv].sort((a, b) => a.y - b.y).map((L) => ({ L, y: Math.round(L.y) - 2 }));
    let pushed = 0;
    for (let i = 1; i < rows.length; i++) {
      const y = Math.max(rows[i].y, rows[i - 1].y + 12);
      pushed += y - rows[i].y; rows[i].y = y;
    }
    const up = Math.round(pushed / rows.length);
    ctx.textBaseline = 'bottom';
    for (const { L, y } of rows) halo(ctx, `${L.v} (${fmt(L.price, precision)})`, tx, y - up, L.color);
  }
  function paintPos(ctx, d, g, hot) {
    const a = hot ? 0.24 : 0.16, wd = g.xb - g.xa;
    ctx.fillStyle = rgba(COL.up, a); ctx.fillRect(g.xa, Math.min(g.ye, g.yt), wd, Math.abs(g.yt - g.ye));
    ctx.fillStyle = rgba(COL.down, a); ctx.fillRect(g.xa, Math.min(g.ye, g.ys), wd, Math.abs(g.ys - g.ye));
    const y = crisp(g.ye, 1);
    ctx.lineWidth = 1; ctx.strokeStyle = '#c9d1dc';
    ctx.beginPath(); ctx.moveTo(g.xa, y); ctx.lineTo(g.xb, y); ctx.stroke();
    if (g.path) { // de la entrada a donde salió (o a como va)
      ctx.strokeStyle = g.path.col; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(g.path.x0, g.ye); ctx.lineTo(g.path.x, g.path.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const B of g.boxes) {
      ctx.fillStyle = B.bg; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(B.x, B.y, B.w, B.h, 3); else ctx.rect(B.x, B.y, B.w, B.h);
      ctx.fill();
      B.lines.forEach((t, i) => { ctx.fillStyle = B.fg[i] || B.fg[0]; ctx.fillText(t, B.x + B.w / 2, B.y + 10.5 + i * 14); });
    }
  }
  const PAINT = {
    ret: paintFib, phy: paintFib, long: paintPos, short: paintPos,
    line(ctx, d, g) {
      ctx.lineWidth = d.w; ctx.strokeStyle = d.color;
      ctx.beginPath(); ctx.moveTo(g.ax, g.ay); ctx.lineTo(g.bx, g.by); ctx.stroke();
    },
    hline(ctx, d, g) {
      const y = crisp(g.y1, d.w);
      ctx.lineWidth = d.w; ctx.strokeStyle = d.color;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.w, y); ctx.stroke();
      if (!d.lab) return;
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      halo(ctx, fmt(d.p1, precision), g.w - 4, y - 1 - d.w / 2, d.color);
    },
    rect(ctx, d, g) {
      const x = crisp(g.xa, d.w), y = crisp(g.ya, d.w), w = Math.round(g.xb - g.xa), h = Math.round(g.yb - g.ya);
      if (d.fill) { ctx.fillStyle = rgba(d.color, 0.14); ctx.fillRect(x, y, w, h); }
      ctx.lineWidth = d.w; ctx.strokeStyle = d.color; ctx.strokeRect(x, y, w, h);
    },
    text(ctx, d, g, hot) {
      if (!d.text) return;
      ctx.font = `${d.size}px ${FONT}`; ctx.textBaseline = 'middle';
      halo(ctx, d.text, g.x1, g.y1, d.color);
      if (!hot) return;
      ctx.lineWidth = 1; ctx.strokeStyle = '#4aa3ff'; ctx.setLineDash([3, 3]);
      ctx.strokeRect(Math.round(g.xa) - 3.5, Math.round(g.ya) + 0.5, Math.round(g.xb - g.xa) + 7, Math.round(g.yb - g.ya));
      ctx.setLineDash([]);
    },
    rule(ctx, d, g) {
      const col = g.up ? COL.up : COL.down, mx = (g.x1 + g.x2) / 2, my = (g.y1 + g.y2) / 2, B = g.box;
      ctx.fillStyle = rgba(col, 0.13); ctx.fillRect(g.xa, g.ya, g.xb - g.xa, g.yb - g.ya);
      ctx.lineWidth = 1; ctx.strokeStyle = col;
      arrow(ctx, crisp(mx, 1), g.y1, crisp(mx, 1), g.y2); arrow(ctx, g.x1, crisp(my, 1), g.x2, crisp(my, 1));
      ctx.fillStyle = col; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(B.x, B.y, B.w, B.h, 3); else ctx.rect(B.x, B.y, B.w, B.h);
      ctx.fill();
      ctx.fillStyle = '#0d1117'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      g.txt.forEach((t, i) => ctx.fillText(t, B.x + B.w / 2, B.y + 10.5 + i * 14));
    },
  };
  function paintDraws(ctx) {
    const list = drawsOf(cfg.symbol);
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const d of draft ? [...list, draft] : list) {
      const g = geom(d);
      if (!g) continue;
      const hot = d === sel || d === hov || d === draft;
      ctx.font = `11px ${FONT}`; ctx.textAlign = 'left';
      PAINT[d.k](ctx, d, g, hot);
      if (!hot) continue;
      for (const q of g.hs) {
        ctx.beginPath(); ctx.arc(q.x, q.y, 4.5, 0, 2 * Math.PI);
        ctx.fillStyle = '#0d1117'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#4aa3ff'; ctx.stroke();
      }
    }
    ctx.restore();
  }
  // La librería pinta los dibujos con el resto de la gráfica: se mueven y escalan con ella.
  let askPaint = null;
  const drawViews = [{
    zOrder: () => 'top',
    renderer: () => ({ draw: (target) => target.useMediaCoordinateSpace((s) => paintDraws(s.context)) }),
  }];
  candleS.attachPrimitive({
    attached: (p) => { askPaint = p.requestUpdate; },
    detached: () => { askPaint = null; },
    updateAllViews: () => {},
    paneViews: () => drawViews,
    hitTest: (x, y) => (!tool && hit(x, y, 'mouse') ? { cursorStyle: 'pointer', externalId: 'dibujo', zOrder: 'top' } : null),
  });
  const redraw = () => { if (askPaint) askPaint(); };

  // ---- Cuánto falta para que cierre la vela ----
  // Bajo la etiqueta del precio, en el eje. Solo cripto: opera sin parar y cada vela cierra a su hora;
  // la bolsa corta la última del día y tiene festivos. La hora es la de Binance (viene en cada mensaje)
  // si el reloj del equipo está corrido más de dos segundos.
  let skew = 0;
  function closesIn() { // → '03:21', '2:03:21', '3d 04h' o '' si no aplica
    const n = D.ms.length;
    if (!cfg.count || !n || !marketOf(cfg.symbol).ws) return '';
    const s = Math.max(0, Math.ceil((addIv(cfg.interval, D.ms[n - 1], 1) - Date.now() - skew) / 1000)), two = (x) => String(x).padStart(2, '0');
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return d ? `${d}d ${two(h)}h` : h ? `${h}:${two(m)}:${two(s % 60)}` : `${two(m)}:${two(s % 60)}`;
  }
  const countViews = [{
    coordinate: () => { const n = D.c.length, y = n ? candleS.priceToCoordinate(D.c[n - 1]) : null; return y === null ? -100 : y + 17; }, // justo debajo de la etiqueta del precio
    text: closesIn,
    textColor: () => '#0d1117',
    backColor: () => { const n = D.c.length - 1; return n >= 0 && D.c[n] >= D.o[n] ? COL.up : COL.down; },
    // Mirando la historia no, que la etiqueta de arriba es la de otra vela; en la imagen para compartir, tampoco.
    visible: () => lastBtn.hidden && !shooting && !!closesIn(), tickVisible: () => false,
  }];
  candleS.attachPrimitive({ updateAllViews: () => {}, priceAxisViews: () => countViews });
  setInterval(() => { if (!document.hidden && closesIn()) redraw(); }, 1000);

  function paneCell() { const pe = panes[0].getHTMLElement(); return pe && (pe.cells ? pe.cells[1] : pe); } // el panel de precio, sin su eje
  function at(e, loose) { // el puntero dentro del panel de precio; null si cae fuera (salvo loose)
    const c = paneCell();
    if (!c) return null;
    const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    return loose || (x >= 0 && y >= 0 && x <= r.width && y <= r.height) ? { x, y } : null;
  }
  function anchor(p, e, free) { // punto del panel → { t, p }; cerca del máximo o del mínimo de la vela, se pega (salvo free o Ctrl)
    const i = Math.round(chart.timeScale().coordinateToLogical(p.x));
    let price = candleS.coordinateToPrice(p.y);
    if (i >= 0 && i < D.ms.length && !e.ctrlKey && !free) {
      let best = e.pointerType === 'touch' ? 18 : 9;
      for (const v of [D.h[i], D.l[i]]) {
        const dy = Math.abs(candleS.priceToCoordinate(v) - p.y);
        if (dy < best) { best = dy; price = v; }
      }
    }
    return { t: secOf(i), p: price };
  }
  function place(d, n, p, e) { // lleva el punto n (1 o 2) del dibujo a donde está el puntero
    if (POS[d.k]) { Object.assign(d, posAt(d.k, p, e)); return; } // recién puesta, la posición entera sigue al puntero
    const a = anchor(p, e, d.k === 'text');
    if (d.k === 'line' && e.shiftKey) a.p = d['p' + (3 - n)]; // con Mayús la línea queda horizontal
    if (ONE_POINT[d.k]) { d.t1 = d.t2 = a.t; d.p1 = d.p2 = a.p; return; }
    d['t' + n] = a.t; d['p' + n] = a.p;
  }
  function freeze() { // mientras se dibuja o se arrastra un dibujo, el puntero no desplaza la gráfica (la rueda sí)
    const on = !(tool || grab);
    chart.applyOptions({ handleScroll: { pressedMouseMove: on, horzTouchDrag: on, vertTouchDrag: on }, handleScale: { pinch: on } });
  }
  // Con el dedo la librería no pinta la cruz al arrastrar, y el dedo tapa el punto: mientras se pone
  // o se mueve uno, la cruz va donde queda, con su precio en el eje, para llevarlo al máximo o al
  // mínimo de una vela como se hace con el ratón.
  let crossed = false;
  function crossAt(e, t, p) {
    if (e.pointerType === 'mouse') return;
    const i = t == null ? -1 : logicalOf(t), n = D.t.length;
    if (i < 0 || p == null || !isFinite(p)) { uncross(); return; }
    chart.setCrosshairPosition(p, i < n ? D.t[i] : futT[i - n] || wall(futAt(i - n)), candleS);
    crossed = true;
  }
  function uncross() { if (crossed) { crossed = false; chart.clearCrosshairPosition(); } }
  function crossDraft(e, n) { const d = draft, k = POS[d.k] ? 1 : n; crossAt(e, d['t' + k], d['p' + k]); }
  function crossGrab(e, p) { // el punto que mueve el dedo
    const d = grab.d, part = grab.part;
    if (part === 'p1' || part === 'p2') crossAt(e, d['t' + part[1]], d['p' + part[1]]);
    else if (part === 'tp') crossAt(e, d.t1, d.p2);
    else if (part === 'sl') crossAt(e, d.t1, d.sl);
    else if (part === 'end') crossAt(e, d.t2, d.p1);
    else if (d.k === 'hline') crossAt(e, secOf(Math.round(chart.timeScale().coordinateToLogical(p.x))), d.p1);
    else uncross();
  }

  // Opciones del dibujo seleccionado. Lo que se le cambie a uno (salvo las temporalidades y lo
  // escrito) queda en cfg.drawDef y es como nace el siguiente de su clase.
  const dcEl = $('drawCfg');
  const KIND = { line: 'Línea', hline: 'Línea horizontal', rect: 'Rectángulo', text: 'Texto', rule: 'Regla', ret: 'Retroceso de Fibonacci', phy: 'PHY', long: 'Posición larga', short: 'Posición corta' };
  function syncDrawCfg() {
    if (!sel) cfgFor = null; else if (cfgFor) cfgFor = sel; // abiertas, siguen a la selección
    dcEl.hidden = !cfgFor;
    if (!cfgFor) return;
    $('dcTitle').textContent = tr(KIND[sel.k]);
    dcEl.dataset.kind = sel.k;
    for (const r of dcEl.querySelectorAll('[data-for]')) r.hidden = !r.dataset.for.split(' ').includes(sel.k); // cada clase, sus opciones
    $('dcIvs').replaceChildren(...[...new Set([...barIvs(), ...(sel.ivs || [])])].sort(byLen).map((iv) => {
      const b = mk('button', !sel.ivs || sel.ivs.includes(iv) ? 'on' : '', ivLabel(iv)); b.type = 'button'; b.dataset.iv = iv; return b;
    }));
    for (const f of dcEl.querySelectorAll('[data-o]')) {
      const v = sel[f.dataset.o];
      if (f.type === 'checkbox') f.checked = !!v;
      else if (v !== undefined && f !== document.activeElement) f.value = 'price' in f.dataset ? +v.toFixed(precision) : v;
    }
  }
  dcEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !sel) return;
    if (!b.dataset.iv) { cfgFor = null; syncTools(); return; } // cerrar
    const all = barIvs(), on = new Set(sel.ivs || all); // en qué temporalidades se ve: al menos en una
    if (!on.delete(b.dataset.iv)) on.add(b.dataset.iv); else if (!on.size) return;
    if (all.every((iv) => on.has(iv)) && on.size === all.length) delete sel.ivs; else sel.ivs = [...on].sort(byLen);
    save(); syncTools();
  });
  dcEl.addEventListener('input', (e) => {
    const f = e.target, k = f.dataset.o;
    if (!k || !sel) return;
    let v = f.value;
    if (f.type === 'checkbox') v = f.checked;
    else if (f.type === 'number') {
      v = f.step === 'any' ? +f.value : Math.round(+f.value);
      if (!(v >= (f.min === '' ? 0 : +f.min) && v <= (f.max === '' ? Infinity : +f.max)) || !(v > 0)) return;
    } else if (k === 'text') { v = v.trim(); if (!v) return; } // un texto no se queda vacío
    if ('price' in f.dataset) { // entrada, objetivo o stop: mientras se escribe, solo vale si deja la posición en orden
      const q = { ...sel, [k]: v }, up = sel.k === 'long' ? 1 : -1;
      if (!((q.p2 - q.p1) * up > 0 && (q.p1 - q.sl) * up > 0)) return;
      sel[k] = v; save(); redraw(); return;
    }
    sel[k] = v;
    if (k !== 'text') for (const kk of POS[sel.k] ? Object.keys(POS) : [sel.k]) cfg.drawDef[kk][k] = v; // el capital y el riesgo valen para largas y cortas
    save(); redraw();
  });

  function syncTools() {
    for (const b of $('tools').children) if (b.dataset.tool) b.classList.toggle('on', b.dataset.tool === tool);
    $('drawDel').hidden = $('drawCfgBtn').hidden = !sel;
    syncDrawCfg();
    $('drawCfgBtn').classList.toggle('on', !!cfgFor);
    placeTools(); // ⚙ y ✕ alargan la paleta
    el.style.touchAction = tool ? 'none' : '';
    freeze(); redraw();
    syncBack();
  }
  function arm(k) { // arma una herramienta, o la suelta con null
    if (k && !D.ms.length) return;
    closeText(true);
    tool = k; draft = null; press = null;
    if (k) sel = null;
    syncTools();
  }
  function select(d) { if (sel !== d) { sel = d; syncTools(); } }
  function addDraw(d) { (cfg.draws[cfg.symbol] = drawsOf(cfg.symbol)).push(sel = d); save(); keep(); } // el dibujo queda en la gráfica, seleccionado
  function removeSel() {
    const list = drawsOf(cfg.symbol), j = list.indexOf(sel);
    if (j < 0) return;
    list.splice(j, 1);
    if (!list.length) delete cfg.draws[cfg.symbol];
    sel = hov = null; save(); syncTools();
    toast(tr('Dibujo borrado.'), undoBtn);
  }
  function commitDraft() {
    const d = draft;
    draft = null; tool = null;
    if (d.k === 'text') { syncTools(); openText(d); return; } // falta escribirlo
    // Una línea o una regla necesitan dos puntos distintos; un Fibonacci, dos precios distintos;
    // un rectángulo, las dos cosas.
    const dp = d.p1 !== d.p2, dt = d.t1 !== d.t2;
    if (ONE_POINT[d.k] || POS[d.k] || (d.k === 'rect' ? dp && dt : d.k === 'ret' || d.k === 'phy' ? dp : dp || dt)) addDraw(d);
    syncTools();
  }
  function dragTo(e) {
    const p = at(e, true), d = grab.d, o = grab.o;
    if (!p || (!grab.moved && Math.hypot(p.x - press.x, p.y - press.y) < 3)) return;
    grab.moved = true;
    if (POS[d.k] && grab.part !== 'body') posDrag(d, grab.part, p, e);
    else if (grab.part !== 'body') place(d, grab.part === 'p1' ? 1 : 2, p, e);
    else if (d.k === 'hline') { // solo sube y baja, y se pega al máximo o al mínimo de la vela que hay bajo el puntero
      d.p1 = d.p2 = anchor({ x: p.x, y: candleS.priceToCoordinate(o.p1) + p.y - press.y }, e).p;
    } else { // el dibujo entero: las mismas velas y los mismos píxeles para los dos puntos
      const ts = chart.timeScale();
      const di = Math.round(ts.coordinateToLogical(p.x)) - Math.round(ts.coordinateToLogical(press.x)), dy = p.y - press.y;
      for (const n of [1, 2]) {
        d['t' + n] = secOf(logicalOf(o['t' + n]) + di);
        d['p' + n] = candleS.coordinateToPrice(candleS.priceToCoordinate(o['p' + n]) + dy);
      }
      if (POS[d.k]) d.sl = candleS.coordinateToPrice(candleS.priceToCoordinate(o.sl) + dy);
    }
    crossGrab(e, p);
    redraw();
  }

  // Un texto se escribe ahí mismo, en un campo sobre la gráfica: Intro (o tocar fuera) lo deja y
  // Esc lo descarta. Después se cambia en sus opciones.
  const dtEl = $('drawText');
  let editAt = 0;
  function openText(d) {
    const g = geom(d), c = paneCell();
    if (!g || !c) return;
    const r = c.getBoundingClientRect(), wr = $('work').getBoundingClientRect();
    editing = d; editAt = Date.now();
    dtEl.value = ''; dtEl.hidden = false;
    dtEl.style.left = `${Math.max(2, Math.min(r.left - wr.left + g.x1 - 7, wr.width - dtEl.offsetWidth - 2))}px`;
    dtEl.style.top = `${Math.max(2, r.top - wr.top + g.y1 - dtEl.offsetHeight / 2)}px`;
    dtEl.focus();
  }
  function closeText(store) {
    const d = editing, text = dtEl.value.trim();
    if (!d) return;
    editing = null; dtEl.hidden = true;
    if (store && text) { d.text = text; addDraw(d); }
    syncTools();
  }
  dtEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault(); e.stopPropagation();
    closeText(e.key === 'Enter');
  });
  dtEl.addEventListener('blur', () => {
    // El mismo toque que lo abrió puede quitarle el foco enseguida: se le devuelve en vez de cerrar.
    if (editing && Date.now() - editAt < 400) { setTimeout(() => { if (editing) dtEl.focus(); }, 0); return; }
    closeText(true);
  });

  $('tools').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tool) arm(tool === b.dataset.tool ? null : b.dataset.tool);
    else if (b.id === 'drawDel') removeSel();
    else { cfgFor = cfgFor ? null : sel; syncTools(); }
  });
  // En captura: se decide antes de que la librería vea el gesto.
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !D.ms.length || e.target === lastBtn) return;
    closeText(true);
    const p = at(e);
    if (!p) return;
    press = { x: p.x, y: p.y, h: null };
    if (tool) {
      if (draft) { place(draft, 2, p, e); draftSecond = true; }
      else {
        const a = anchor(p, e, tool === 'text');
        draft = { k: tool, t1: a.t, p1: a.p, t2: a.t, p2: a.p, ...cfg.drawDef[tool] };
        if (tool === 'text') draft.text = '';
        if (POS[tool]) Object.assign(draft, posAt(tool, p, e));
        draftSecond = !!(ONE_POINT[tool] || POS[tool]); // las de un solo punto (y la posición) quedan puestas al soltar
      }
      crossDraft(e, draftSecond ? 2 : 1);
      redraw();
      return;
    }
    const h = press.h = hit(p.x, p.y, e.pointerType);
    if (h && (e.pointerType === 'mouse' || h.d === sel)) { // con el dedo primero se selecciona tocando: arrastrar sin más desplaza la gráfica
      sel = h.d;
      grab = { d: h.d, part: h.part, o: { ...h.d }, moved: false };
      syncTools();
    }
  }, true);
  el.addEventListener('touchmove', (e) => { if ((tool || grab) && e.cancelable) e.preventDefault(); }, { passive: false, capture: true });
  el.addEventListener('dblclick', (e) => { // doble clic sobre un dibujo abre sus opciones
    const p = tool ? null : at(e), h = p && hit(p.x, p.y, 'mouse');
    if (h) { sel = cfgFor = h.d; syncTools(); }
  });
  addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return;
    if (grab) { dragTo(e); return; }
    const over = el.contains(e.target);
    if (draft) {
      if (press || over) { place(draft, 2, at(e, true), e); if (press) crossDraft(e, 2); redraw(); }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const p = over && !tool ? at(e) : null, h = p ? hit(p.x, p.y, 'mouse') : null, d = h ? h.d : null;
    if (d !== hov) { hov = d; redraw(); }
  });
  addEventListener('pointerup', (e) => {
    if (!press || !e.isPrimary) return;
    const pr = press, p = at(e, true);
    press = null; uncross();
    const still = !p || Math.hypot(p.x - pr.x, p.y - pr.y) < 6;
    if (draft) { if (draftSecond || !still) commitDraft(); return; } // dos clics, o un solo arrastre
    if (grab) { if (grab.moved) save(); grab = null; syncTools(); return; }
    if (still) select(pr.h ? pr.h.d : null);
  });
  addEventListener('pointercancel', (e) => {
    if (!press || !e.isPrimary) return;
    press = null; uncross();
    if (draft && (ONE_POINT[draft.k] || POS[draft.k])) { draft = null; redraw(); } // no llegó a soltarse: no se pone
    if (grab) { Object.assign(grab.d, grab.o); grab = null; syncTools(); }
  });

  // ---------- Compartir ----------
  // En el teléfono, el enlace y la imagen salen por el menú de compartir del sistema; en el computador
  // se copian. Nada pasa por el servidor.
  const SITE = 'https://velas.micapi.com/app/';
  const shareBox = $('shareBox'), copyKeys = { link: ['Copiar enlace', 'Compartir enlace'], image: ['Copiar imagen', 'Compartir imagen'] };
  const byShare = () => touchUi.matches && !!navigator.share;
  const aborted = (e) => e && e.name === 'AbortError'; // cerró el menú del sistema sin elegir: no es una falla
  const stamp = () => { const d = new Date(), two = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* sin permiso: a la manera de antes */ }
    const t = document.body.appendChild(mk('textarea')); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* tampoco */ }
    t.remove(); return ok;
  }
  function saveFile(blob, name) {
    const a = mk('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function shareLink() {
    const url = `${SITE}#s=${encodeURIComponent(cfg.symbol)}&iv=${cfg.interval}`;
    if (byShare()) try { await navigator.share({ title: `${label(cfg.symbol)} ${ivLabel(cfg.interval)} · Velas`, url }); return; } catch (e) { if (aborted(e)) return; }
    if (await copyText(url)) toast(tr('Enlace copiado.'), null, null, true); else toast(url, null, null, true);
  }
  // La gráfica como se ve, con los dibujos, más las leyendas (que son texto de la página y hay que
  // pintarlas en su sitio) y un pie. Sin el dibujo seleccionado ni los montos de las posiciones, que
  // salen del capital de cada quien.
  function picture() {
    const was = [sel, hov];
    let shot;
    sel = hov = null; shooting = true;
    if (hoverTime === null) drawLegend(D.t.length - 1);
    try { shot = chart.takeScreenshot(true, false); } finally { [sel, hov] = was; shooting = false; redraw(); }
    const o = el.getBoundingClientRect(), k = shot.width / o.width, foot = 28, cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    cv.width = shot.width; cv.height = shot.height + Math.round(foot * k);
    ctx.fillStyle = '#0d1117'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(shot, 0, 0);
    ctx.scale(k, k); ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const g of LG) for (const e of g.hidden ? [] : g.children) {
      const node = e.firstChild, st = getComputedStyle(e);
      if (e.hidden || !node) continue;
      ctx.font = `${st.fontWeight} ${st.fontSize} ${FONT}`;
      for (const m of node.nodeValue.matchAll(/\S+/g)) { // palabra por palabra: un renglón largo pudo partirse
        const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
        const q = r.getBoundingClientRect();
        halo(ctx, m[0], q.left - o.left, q.top - o.top + q.height / 2, st.color);
      }
    }
    const y = shot.height / k + foot / 2, when = new Date().toLocaleString(EN ? 'en-US' : 'es', { dateStyle: 'medium', timeStyle: 'short' });
    ctx.font = `11px ${FONT}`; ctx.fillStyle = '#8b95a5'; ctx.textAlign = 'left'; ctx.fillText(when, 8, y);
    ctx.font = `600 12px ${FONT}`; ctx.fillStyle = '#c9d1dc'; ctx.textAlign = 'right'; ctx.fillText('velas.micapi.com', o.width - 8, y);
    return cv;
  }
  const png = (cv) => new Promise((ok, no) => { cv.toBlob((b) => (b ? ok(b) : no(new Error('png'))), 'image/png'); });
  const picName = () => `velas-${rawOf(cfg.symbol).replace(/[^A-Z0-9]+/g, '-')}-${ivLabel(cfg.interval)}-${stamp()}.png`;
  function showPic(cv) { $('pic').querySelector('img').src = cv.toDataURL('image/png'); $('pic').hidden = false; syncBack(); }
  function hidePic() { $('pic').hidden = true; $('pic').querySelector('img').removeAttribute('src'); }
  async function shareImage(save) {
    if (!D.t.length) return;
    const cv = picture();
    try {
      if (save) { saveFile(await png(cv), picName()); toast(tr('Imagen guardada en tus descargas.'), null, null, true); return; }
      if (byShare() && navigator.canShare) {
        const file = new File([await png(cv)], picName(), { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(cv) })]);
      toast(tr('Imagen copiada: pégala donde quieras.'), null, null, true);
    } catch (e) { if (!aborted(e)) showPic(cv); } // no dejó compartirla ni copiarla: se muestra, para guardarla a mano
  }
  function openShare(on) {
    shareBox.hidden = !on; $('shareBtn').classList.toggle('on', on); $('shareBtn').setAttribute('aria-expanded', on);
    if (on) {
      for (const b of shareBox.children) if (copyKeys[b.dataset.do]) b.textContent = tr(copyKeys[b.dataset.do][+byShare()]);
      const r = $('shareBtn').getBoundingClientRect();
      shareBox.style.top = `${r.bottom + 4}px`; shareBox.style.right = `${Math.max(4, innerWidth - r.right)}px`;
    }
    syncBack();
  }
  $('shareBtn').addEventListener('click', () => openShare(shareBox.hidden));
  shareBox.addEventListener('click', (e) => {
    const what = e.target.dataset.do;
    if (!what) return;
    openShare(false);
    if (what === 'link') shareLink(); else shareImage(what === 'save');
  });
  addEventListener('pointerdown', (e) => { if (!shareBox.hidden && !shareBox.contains(e.target) && !$('shareBtn').contains(e.target)) openShare(false); });
  $('pic').addEventListener('click', (e) => { if (e.target.tagName !== 'IMG') { hidePic(); syncBack(); } });

  // ---------- Copia de lo guardado ----------
  // Todo lo de este aparato en un texto, para llevarlo a otro o por si acaso. Lo que se trae es de
  // afuera: pasa por cleanCfg como lo guardado, y lo que había queda en BEFORE, para deshacer.
  const BEFORE = 'velas.cfg.antes-de-traer', BROUGHT = 'velas.traida';
  async function saveCopy() {
    const text = S({ velas: 1, fecha: new Date().toISOString(), cfg }), name = `velas-copia-${stamp()}.txt`; // .txt: el menú de compartir de Android no acepta .json
    const file = new File([text], name, { type: 'text/plain' });
    if (byShare() && navigator.canShare && navigator.canShare({ files: [file] })) try { await navigator.share({ files: [file] }); return; } catch (e) { if (aborted(e)) return; }
    if (window.velasEscritorio) { // la app de escritorio no descarga archivos: abre los enlaces en el navegador
      toast(tr(await copyText(text) ? 'Copia en el portapapeles: pégala en un archivo de texto o en un correo para ti.' : 'No se pudo copiar.'), null, null, true);
      return;
    }
    saveFile(file, name); toast(tr('Copia guardada en tus descargas.'), null, null, true);
  }
  function bring(text) {
    const o = text.length < 5e6 ? parseCfg(text.trim()) : null, c = o && o.velas ? o.cfg : o;
    if (!c || typeof c !== 'object' || !(Array.isArray(c.tabs) || Array.isArray(c.lists) || (c.draws && typeof c.draws === 'object'))) { toast(tr('Eso no es una copia de Velas.')); return; }
    const next = cleanCfg(c);
    next.side = cfg.side; // si la lista está a la vista es cosa de cada aparato
    if (!writeKey(BEFORE, S(cfg)) || !writeKey(STORE, S(next))) { toast(tr('No se pudo guardar en este aparato: lo que cambies se pierde al cerrar.')); return; }
    frozen = true; // de aquí a recargar, nada de lo de antes se vuelve a escribir
    try { sessionStorage.setItem(BROUGHT, '1'); } catch { /* sin aviso al volver */ }
    location.reload();
  }
  function broughtBack() { try { const y = sessionStorage.getItem(BROUGHT); sessionStorage.removeItem(BROUGHT); return !!y; } catch { return false; } }
  function undoBring() { const was = readKey(BEFORE); if (parseCfg(was) && writeKey(STORE, was)) { dropKey(BEFORE); frozen = true; location.reload(); } }
  // Se borra lo que se guardó de quien usa la app. Quedan las marcas que no son suyas: que la mudanza ya
  // se hizo (sin ella volvería a traerse lo viejo) y las del conteo de uso (sin ellas contaría como nuevo).
  function wipe() {
    frozen = true;
    for (const k of [STORE, LAST, BROKEN, BEFORE, 'velas.cfg.antes-de-mudanza', CAT, 'velas.lang']) dropKey(k);
    location.reload();
  }
  $('copySave').addEventListener('click', saveCopy);
  $('copyOpen').addEventListener('click', () => { $('copyBox').hidden = !$('copyBox').hidden; if (!$('copyBox').hidden) $('copyBox').scrollIntoView({ block: 'nearest' }); });
  $('copyBack').hidden = !readKey(BEFORE); // pasado el aviso, se puede volver a lo de antes desde aquí
  $('copyBack').addEventListener('click', undoBring);
  $('copyUse').addEventListener('click', () => bring($('copyText').value));
  $('copyPick').addEventListener('click', () => $('copyFile').click());
  $('copyFile').addEventListener('change', (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) file.text().then(bring, () => toast(tr('Eso no es una copia de Velas.'))); });
  let wipeTimer = 0;
  $('wipeBtn').addEventListener('click', (e) => { // pide un segundo clic, como borrar una sección
    const b = e.currentTarget, calm = () => { b.classList.remove('sure'); b.textContent = tr('Borrar lista, dibujos y ajustes'); };
    clearTimeout(wipeTimer);
    if (b.classList.contains('sure')) { wipe(); return; }
    b.classList.add('sure'); b.textContent = tr('¿Borrar todo? Toca otra vez');
    wipeTimer = setTimeout(calm, 4000);
  });

  // ---------- Panel de indicadores ----------
  const cfgEl = $('cfg');
  for (const [id, key] of [['fibRet', 'ret'], ['fibPhy', 'phy']]) {
    $(id).append(...cfg.fib[key].map((_, i) => {
      const row = mk('div', 'row');
      row.innerHTML =
        `<label class="tick"><input type="checkbox" data-k="fib.${key}.${i}.on" aria-label="${tr('Nivel {n}', { n: i + 1 })}"></label>` +
        `<input type="number" data-k="fib.${key}.${i}.v" min="-10" max="50" step="0.001" aria-label="${tr('Valor')}">` +
        `<input type="color" data-k="fib.${key}.${i}.color" aria-label="Color">`;
      return row;
    }));
  }
  $('maRows').append(...cfg.ma.map((_, i) => {
    const row = mk('div', 'row');
    row.innerHTML =
      `<label class="tick"><input type="checkbox" data-k="ma.${i}.on" aria-label="${tr('Media {n}', { n: i + 1 })}"></label>` +
      `<select data-k="ma.${i}.type"><option>EMA</option><option>SMA</option></select>` +
      `<input type="number" data-k="ma.${i}.len" min="1" max="500" step="1" aria-label="${tr('Longitud')}">` +
      `<input type="color" data-k="ma.${i}.color" aria-label="Color">`;
    return row;
  }));
  const fields = [...cfgEl.querySelectorAll('[data-k]')];
  function ref(path) { // → [objeto, clave]
    const ks = path.split('.');
    let o = cfg;
    for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
    return [o, ks[ks.length - 1]];
  }
  function syncForm() {
    for (const f of fields) {
      const [o, k] = ref(f.dataset.k);
      if (f.type === 'checkbox') f.checked = o[k]; else f.value = o[k];
    }
    cfgEl.querySelector('[data-k="sqz.bbMult"]').disabled = cfg.sqz.lazyBear;
  }
  function applyLook() { // colores de subida y bajada, y velas huecas
    const { up, down, sqz, macd, signal } = LOOKS[cfg.look], hollow = cfg.hollow;
    Object.assign(COL, { up, down, sqz, macd, signal, volUp: rgba(up, 0.28), volDown: rgba(down, 0.28), diPlus: up, diMinus: down });
    document.documentElement.style.setProperty('--up', up); document.documentElement.style.setProperty('--down', down);
    candleS.applyOptions({ upColor: hollow ? 'rgba(0, 0, 0, 0)' : up, downColor: down, wickUpColor: up, wickDownColor: down, borderVisible: hollow, borderUpColor: up, borderDownColor: down });
    diPS.applyOptions({ color: up }); diMS.applyOptions({ color: down });
    macdL.applyOptions({ color: macd }); macdS.applyOptions({ color: signal });
  }
  function applyCfg() {
    cfg.ma.forEach((m, i) => maS[i].applyOptions({ visible: m.on, color: m.color }));
    applyLook();
    volS.applyOptions({ visible: cfg.volume }); volMaS.applyOptions({ visible: cfg.volume });
    syncPanel();
    LG[1].hidden = !cfg.panel;
    eye.classList.toggle('off', !cfg.panel);
    eye.title = tr(cfg.panel ? 'Ocultar {x}' : 'Mostrar {x}', { x: tr(OSC[cfg.osc]) });
    eye.lastElementChild.textContent = cfg.osc === 'sqz' ? 'Squeeze · ADX' : OSC[cfg.osc];
    for (const e of cfgEl.querySelectorAll('[data-osc]')) e.hidden = e.dataset.osc !== cfg.osc; // los ajustes de lo que muestra el panel
    eye.setAttribute('aria-label', eye.title);
    eye.setAttribute('aria-expanded', cfg.panel);
    levelLine.applyOptions({ price: cfg.adx.level });
    rsiLines[0].applyOptions({ price: cfg.rsi.hi }); rsiLines[1].applyOptions({ price: cfg.rsi.lo });
    chart.priceScale('right', 0).applyOptions({ mode: cfg.log ? LWC.PriceScaleMode.Logarithmic : LWC.PriceScaleMode.Normal });
    syncForm(); syncBar();
    legendIdx = -1;
    renderAll();
    syncTools(); // los niveles de Fibonacci también son ajustes
  }
  eye.addEventListener('click', () => { cfg.panel = !cfg.panel; save(); applyCfg(); placeLegends(); });
  let cfgTimer = 0;
  cfgEl.addEventListener('input', (e) => {
    const f = e.target;
    if (!f.dataset.k) return;
    const [o, k] = ref(f.dataset.k);
    if (f.type === 'checkbox') o[k] = f.checked;
    else if (f.type === 'number') {
      const v = +f.value, lo = +f.min, hi = +f.max;
      if (!(v >= lo && v <= hi)) return;               // a medio escribir o fuera de rango
      o[k] = f.step === '1' ? Math.round(v) : v;
    } else o[k] = f.value;
    if (k === 'osc') cfg.panel = true; // quien elige qué ver abajo, lo quiere ver
    clearTimeout(cfgTimer);
    cfgTimer = setTimeout(() => { save(); applyCfg(); }, f.type === 'number' || f.type === 'color' ? 250 : 0);
  });
  $('cfgBtn').addEventListener('click', () => {
    cfgEl.hidden = !cfgEl.hidden;
    $('cfgBtn').classList.toggle('on', !cfgEl.hidden);
    syncBack();
  });
  for (const b of $('langRow').querySelectorAll('button')) { // Español / English: queda guardado y la app vuelve a abrir
    b.classList.toggle('on', b.dataset.lang === I18N.lang);
    b.addEventListener('click', () => I18N.set(b.dataset.lang));
  }
  $('resetBtn').addEventListener('click', () => {
    const keep = { symbol: cfg.symbol, interval: cfg.interval, tabs: cfg.tabs, tab: cfg.tab, lists: cfg.lists, side: cfg.side, names: cfg.names, draws: cfg.draws, ivs: cfg.ivs, v: cfg.v };
    cfg = Object.assign(clone(DEFAULTS), keep);
    const did = changedKeys(true).length > 0; // si ya todo estaba de fábrica, no hay paso que deshacer
    save(false, true); applyCfg();
    toast(tr('Ajustes de fábrica.'), did ? undoBtn : null, null, true);
  });

  // ---------- Atrás, en el teléfono ----------
  // El gesto o el botón de atrás cierra lo que haya abierto sobre la gráfica (sugerencias, menú,
  // herramienta armada, opciones de un dibujo, indicadores, lista) en vez de salir de la app. Mientras haya algo
  // abierto se mantiene una entrada propia en el historial: "atrás" la consume y se cierra lo de
  // más encima; si se cierra a mano, la entrada se retira sola.
  const touchUi = matchMedia('(pointer: coarse)');
  let backArmed = !!(history.state && history.state.velas); // hay una entrada nuestra en el historial
  let backing = false;                                      // la estamos retirando nosotros
  const overlayOpen = () => !$('pic').hidden || !shareBox.hidden || !sugEl.hidden || !ivBox.hidden || !menuEl.hidden || !!tool || !!cfgFor || !cfgEl.hidden || (narrow.matches && cfg.side);
  function syncBack() {
    if (!touchUi.matches || backing) return;
    const open = overlayOpen();
    if (open && !backArmed) { history.pushState({ velas: 1 }, ''); backArmed = true; }
    else if (!open && backArmed) {
      backArmed = false; backing = true; history.back();
      setTimeout(() => { backing = false; }, 600); // por si el navegador no avisa
    }
  }
  addEventListener('popstate', () => {
    if (backing) { backing = false; syncBack(); return; }
    if (!backArmed) return;
    backArmed = false;
    if (!$('pic').hidden) hidePic();
    else if (!shareBox.hidden) openShare(false);
    else if (!sugEl.hidden) { const inp = sug.inp; sugHide(); inp.blur(); }
    else if (!ivBox.hidden) { ivBox.hidden = true; renderIvs(); }
    else if (!menuEl.hidden) hideMenu();
    else if (tool) arm(null);
    else if (cfgFor) { cfgFor = null; syncTools(); }
    else if (!cfgEl.hidden) { cfgEl.hidden = true; $('cfgBtn').classList.remove('on'); }
    else if (narrow.matches && cfg.side) { cfg.side = false; save(); syncBar(); }
    syncBack(); // si quedó algo abierto, el siguiente "atrás" lo cierra
  });

  // ---------- Arranque ----------
  // Servida por https es instalable; el service worker guarda la cáscara para abrir sin red.
  if (location.protocol !== 'file:') { // desde un archivo local el navegador no deja leer el manifiesto
    const link = document.head.appendChild(document.createElement('link'));
    link.rel = 'manifest'; link.href = 'manifest.webmanifest';
  }
  if ((location.protocol === 'https:' || location.hostname === 'localhost') && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Ya instalada (app de escritorio, de tienda o agregada desde el navegador): no se ofrece instalarla.
  if (window.velasEscritorio) shareBox.querySelector('[data-do="save"]').hidden = true; // esa app no descarga archivos
  if (window.velasEscritorio || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches) $('instalarP').hidden = true;

  // ---------- Aviso de versión nueva ----------
  // Quien todavía abre velas.andino.trade usa la app vieja de una tienda (o un marcador viejo). Se le
  // pide actualizar: la tienda le instala la que abre velas.micapi.com, y la mudanza le lleva lo suyo.
  // Sin tienda reconocible, el botón abre la dirección nueva por la misma mudanza (?tienda=web).
  if (location.hostname === 'velas.andino.trade' && !sessionStorage.getItem('velas.nueva.no')) {
    const ua = navigator.userAgent, app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    const android = /Android/.test(ua) && (app || document.referrer.startsWith('android-app://'));
    const ir = $('nuevaIr');
    if (android) ir.href = 'https://play.google.com/store/apps/details?id=com.micapi.velas';
    else if (/Windows/.test(ua) && app) ir.href = 'ms-windows-store://pdp/?productid=9N6BXXMV1015';
    else { ir.href = 'https://velas.micapi.com/app/?tienda=web'; ir.textContent = tr('Ir a la dirección nueva'); ir.removeAttribute('target'); }
    $('nueva').hidden = false;
    $('nuevaNo').onclick = () => { $('nueva').hidden = true; sessionStorage.setItem('velas.nueva.no', '1'); };
  }
  window.velas = {
    chart, series: { candle: candleS, sqz: sqzS, adx: adxS, rsi: rsiS, macd: macdL }, closesIn, get data() { return D; }, get cfg() { return cfg; }, get ind() { return I; },
    draw: { geom, get tool() { return tool; }, get sel() { return sel; }, get editing() { return editing; }, get list() { return drawsOf(cfg.symbol); } },
    tabs: { show: showTab, open: openTab, close: closeTab, has: (i) => snaps.has(cfg.tabs[i]) }, future: futAt, undo,
  };
  syncBar();
  applyCfg();
  load(cfg.symbol, cfg.interval).then(checkLink(linked));
  if (news) toast(news === 'full' ? tr('Ya hay {n} pestañas abiertas: cierra alguna.', { n: MAX_TABS }) : tr(news));
  if (broughtBack()) toast(tr('Copia traída.'), undoBring);
})();
