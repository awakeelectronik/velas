#!/usr/bin/env python3
"""Velas API: velas de la bolsa (Yahoo Finance) con la forma de las de Binance, y su buscador.

    GET /klines?symbol=AAPL&interval=1h&limit=1000[&startTime=ms][&endTime=ms]
    → {"rows": [[aperturaMs, "o", "h", "l", "c", "v"], …], "meta": {name, exchange, currency, open, at}}
    GET /search?q=appl
    → {"rows": [["AAPL", "Apple Inc.", "NASDAQ", "EQUITY"], …]}   (símbolo, nombre, bolsa, clase)

Solo biblioteca estándar. Escucha en 127.0.0.1 detrás de nginx. No es un proxy abierto: solo habla
con el endpoint de gráficas de Yahoo y con su buscador de símbolos, con la entrada validada, y
guarda en memoria las series y las búsquedas para no repetir la consulta.
"""
import argparse
import calendar
import gzip
import json
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from array import array
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

YAHOO = ('https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com')
DAY = 86400

# intervalo de la app → (intervalo de Yahoo, segundos, historia completa, cola para refrescar)
INTERVALS = {
    '1m': ('1m', 60, 'range=7d', 'range=1d'),
    '5m': ('5m', 300, 'range=60d', 'range=1d'),
    '15m': ('15m', 900, 'range=60d', 'range=1d'),
    '1h': ('1h', 3600, 'range=730d', 'range=5d'),
    '4h': ('4h', 14400, 'range=730d', 'range=5d'),
    '1d': ('1d', DAY, 'years=20', 'range=5d'),
    '1w': ('1wk', 7 * DAY, 'years=40', 'range=1mo'),
}

# Nombres cómodos (los de TradingView y los de uso corriente) → símbolo de Yahoo.
ALIASES = {
    # S&P 500: el futuro E-mini (CME), que abre el domingo a las 18:00 ET y corre de noche; el índice
    # de contado (solo 9:30–16:00) queda en GSPC / ^GSPC.
    'SPX': 'ES=F', 'SPX500': 'ES=F', 'SPX500USD': 'ES=F', 'US500': 'ES=F', 'SP500': 'ES=F', 'ES': 'ES=F',
    'GSPC': '^GSPC',
    'NDX': '^NDX', 'NAS100': '^NDX', 'NAS100USD': '^NDX', 'US100': '^NDX', 'IXIC': '^IXIC',
    'DJI': '^DJI', 'US30': '^DJI', 'RUT': '^RUT', 'US2000': '^RUT',
    'VIX': '^VIX', 'DXY': 'DX-Y.NYB', 'US10Y': '^TNX', 'TNX': '^TNX',
    'GOLD': 'GC=F', 'XAUUSD': 'GC=F', 'SILVER': 'SI=F', 'XAGUSD': 'SI=F', 'PLATINUM': 'PL=F', 'COPPER': 'HG=F',
    'USOIL': 'CL=F', 'WTI': 'CL=F', 'UKOIL': 'BZ=F', 'BRENT': 'BZ=F', 'NATGAS': 'NG=F',
    'BRKB': 'BRK-B', 'BRK.B': 'BRK-B', 'BRKA': 'BRK-A', 'BRK.A': 'BRK-A',
    'EURUSD': 'EURUSD=X', 'GBPUSD': 'GBPUSD=X', 'USDJPY': 'JPY=X', 'USDCOP': 'COP=X', 'USDMXN': 'MXN=X', 'USDBRL': 'BRL=X',
}
SYMBOL_RE = re.compile(r'^[A-Z0-9^][A-Z0-9^=.\-]{0,19}$')
# Al revés, para el buscador: el símbolo de Yahoo → el nombre con que la app lo conoce (el primero de
# la tabla), para que GC=F y GOLD no queden como dos símbolos distintos con sus propios dibujos.
CANON = {}
for _alias, _symbol in ALIASES.items():
    CANON.setdefault(_symbol, _alias)

FULL_TTL = 6 * 3600   # la historia se vuelve a pedir entera cada tanto (splits, correcciones)
LIVE_TTL = 3          # con el mercado abierto, la cola se refresca como mucho cada 3 s
IDLE_TTL = 60         # con el mercado cerrado, cada minuto
MISS_TTL = 600        # un símbolo que no existe no se vuelve a preguntar en 10 minutos
RETRY_MAX = 30        # tras un fallo, cada serie espera 2, 4, 8… s (hasta esto) antes de volver a preguntar
PAUSE, PAUSE_MAX = 30, 300  # si Yahoo limita (429) en sus dos servidores, nadie le pregunta por un rato
MAX_SERIES = 48       # series en memoria (cada una ≤ ~250 KB)
MAX_LIMIT = 1000
SEARCH_TTL = 24 * 3600  # lo que Yahoo contesta a una búsqueda sirve un día
MAX_SEARCHES = 4000     # búsquedas en memoria (cada una < 1 KB)
MAX_QUERY = 40
# Lo que la app sabe graficar. Fuera quedan las opciones y lo que Yahoo no clasifica.
SEARCH_TYPES = ('EQUITY', 'ETF', 'INDEX', 'FUTURE', 'CURRENCY', 'CRYPTOCURRENCY', 'MUTUALFUND')

# Futuros de CME, COMEX y NYMEX (índices, metales, energía). Yahoo les pone por sesión el día entero;
# la de verdad (Globex) va del domingo 18:00 al viernes 17:00 de Nueva York, con pausa diaria de 17 a 18.
GLOBEX = ('CME', 'CMX', 'NYM')


class NotFound(Exception):
    pass


class Empty(NotFound):
    """El símbolo puede existir, pero no tiene velas en ese intervalo (un fondo no las tiene de 1 minuto)."""


class Upstream(Exception):
    pass


def globex_open(now, gmtoffset):
    """¿Está abierta la sesión Globex? `gmtoffset`: el de Nueva York (Yahoo lo da con el horario de verano
    ya aplicado). No conoce los festivos: esos días dirá abierta y la app mostrará el dato viejo."""
    t = datetime.fromtimestamp(now + gmtoffset, timezone.utc)
    wd, h = t.weekday(), t.hour  # lunes = 0
    if wd == 5 or (wd == 6 and h < 18) or (wd == 4 and h >= 17):
        return False
    return h != 17


def resolve(text):
    """Texto del usuario → símbolo de Yahoo, o None si no tiene forma de símbolo."""
    s = (text or '').strip().upper()
    s = ALIASES.get(s, s)
    return s if SYMBOL_RE.match(s) else None


# ---------- Yahoo ----------
_gate = threading.Semaphore(4)     # consultas simultáneas a Yahoo
_pace = threading.Lock()
_last_call = [0.0]
_pause = [0.0, 0]                  # [hasta cuándo no se le pregunta a Yahoo, segundos de la última pausa]


def yahoo(path, pick):
    """GET a Yahoo, por turno y sin pasar de ~5 consultas por segundo en total. `pick` saca del JSON lo
    que interesa: si la respuesta no trae esa forma se prueba el otro host. Lanza NotFound o Upstream.
    Si los dos limitan (429), se le deja de preguntar 30 s, y el doble cada vez hasta 5 minutos:
    insistir solo alarga el castigo."""
    err, limited = None, 0
    if time.time() < _pause[0]:
        raise Upstream('en pausa por límite')
    with _gate:
        if time.time() < _pause[0]:  # empezó mientras se hacía fila
            raise Upstream('en pausa por límite')
        with _pace:
            wait = _last_call[0] + 0.2 - time.time()
            if wait > 0:
                time.sleep(wait)
            _last_call[0] = time.time()
        for host in YAHOO:
            req = urllib.request.Request(host + path, headers={'User-Agent': 'Mozilla/5.0', 'Accept-Encoding': 'gzip'})
            try:
                with urllib.request.urlopen(req, timeout=12) as r:
                    raw = r.read()
                    if r.headers.get('Content-Encoding') == 'gzip':
                        raw = gzip.decompress(raw)
                out = pick(json.loads(raw))
                _pause[1] = 0
                return out
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    raise NotFound(path)
                if e.code in (400, 422):
                    raise Empty(path)
                limited += e.code == 429
                err = 'HTTP %d' % e.code
            except Exception as e:  # red, JSON roto
                err = type(e).__name__
        if limited == len(YAHOO):
            with _pace:
                if time.time() >= _pause[0]:  # las que ya iban en camino no la vuelven a doblar
                    _pause[1] = min(PAUSE_MAX, _pause[1] * 2 or PAUSE)
                    _pause[0] = time.time() + _pause[1]
    raise Upstream(err or 'sin respuesta')


def fetch_chart(symbol, yinterval, query, now=None):
    """Una respuesta del endpoint de gráficas. `query` es 'range=…' o 'years=N'."""
    now = now or time.time()
    if query.startswith('years='):
        years = int(query[6:])
        query = 'period1=%d&period2=%d' % (now - years * 365 * DAY, now + DAY)
    path = '/v8/finance/chart/%s?interval=%s&%s&includePrePost=false' % (urllib.parse.quote(symbol, safe=''), yinterval, query)
    res = yahoo(path, lambda j: j['chart']['result'])
    if not res:
        raise NotFound(symbol)
    return res[0]


_search_gate = threading.BoundedSemaphore(2)  # búsquedas a la vez: la mitad del turno de Yahoo
SEARCH_WAIT = 3.0                             # lo que una búsqueda espera su turno antes de rendirse


def fetch_search(q):
    """Lo que el buscador de Yahoo conoce por símbolo o por nombre, en su orden. Las búsquedas
    comparten con las velas el turno de Yahoo y no pueden ocuparlo entero: van de a dos. Quien
    teclea manda una por letra y cada una tarda más que la pausa entre letras, así que las demás
    esperan su turno (poco: la que no lo consigue falla y la app se queda con lo que ya sabe)."""
    if not _search_gate.acquire(timeout=SEARCH_WAIT):
        raise Upstream('búsquedas ocupadas')
    try:
        path = '/v1/finance/search?q=%s&quotesCount=10&newsCount=0&listsCount=0&enableFuzzyQuery=false' % urllib.parse.quote(q, safe='')
        return yahoo(path, lambda j: j['quotes'])
    finally:
        _search_gate.release()


def _text(v, n):
    return ' '.join(v.split())[:n] if isinstance(v, str) else ''


def parse_search(quotes):
    """Respuesta del buscador → [[símbolo, nombre, bolsa, clase]], solo lo que la app puede abrir.
    Fuera queda lo que se llama igual que un alias (la acción ES, Eversource, se pediría como ES y eso
    es el futuro del S&P): la app no tiene cómo nombrarla sin abrir otra cosa."""
    rows = []
    for x in quotes if isinstance(quotes, list) else []:
        if not isinstance(x, dict):
            continue
        sym, kind = x.get('symbol'), x.get('quoteType')
        if not isinstance(sym, str) or kind not in SEARCH_TYPES or not SYMBOL_RE.match(sym):
            continue
        if ALIASES.get(sym, sym) != sym:
            continue
        rows.append([CANON.get(sym, sym), _text(x.get('longname'), 60) or _text(x.get('shortname'), 60), _text(x.get('exchDisp'), 30), kind])
    return rows


class Searches:
    """Búsquedas ya hechas. Lo que se escribe letra a letra se repite mucho entre usuarios."""

    def __init__(self, fetch=fetch_search, clock=time.time):
        self.fetch, self.clock = fetch, clock
        self.hits = OrderedDict()  # consulta → (vence, filas)
        self.lock = threading.Lock()

    def get(self, text):
        """Las filas de esa consulta. Lanza ValueError si no es una consulta, o Upstream."""
        q = ' '.join((text or '').lower().split())
        if not q or len(q) > MAX_QUERY or not q.isprintable():
            raise ValueError('q')
        now = self.clock()
        with self.lock:
            hit = self.hits.get(q)
            if hit and hit[0] > now:
                self.hits.move_to_end(q)
                return hit[1]
        try:
            rows = parse_search(self.fetch(q))
        except NotFound:  # Yahoo rechazó la consulta: no hay nada con eso
            rows = []
        with self.lock:
            self.hits[q] = (now + SEARCH_TTL, rows)
            self.hits.move_to_end(q)
            while len(self.hits) > MAX_SEARCHES:
                self.hits.popitem(last=False)
        return rows


def parse_chart(res, interval):
    """Respuesta de Yahoo → (filas [(ts, o, h, l, c, v)], meta). Limpia tres rarezas:
    velas nulas (minutos sin operaciones), la foto del último precio que Yahoo añade al final como
    si fuera una vela, y los tiempos de las velas diarias y semanales (hora de apertura → fecha)."""
    m = res.get('meta') or {}
    ts = res.get('timestamp') or []
    q = ((res.get('indicators') or {}).get('quote') or [{}])[0]
    o, h, l, c, v = (q.get(k) or [] for k in ('open', 'high', 'low', 'close', 'volume'))
    rows = []
    for i, t in enumerate(ts):
        if i >= len(c) or None in (o[i], h[i], l[i], c[i]):
            continue
        rows.append([t, o[i], h[i], l[i], c[i], (v[i] if i < len(v) and v[i] else 0)])

    step = INTERVALS[interval][1]
    if step < DAY:
        # Foto final: plana, sin volumen y con la hora del último negocio. Dentro de la última vela
        # (o justo en su borde: el precio de cierre de la sesión) es su cierre; más allá, cuando las
        # velas de Yahoo vienen atrasadas, es la vela en curso.
        if len(rows) >= 2:
            t, po, ph, pl, pc, pv = rows[-1]
            end = ((m.get('currentTradingPeriod') or {}).get('regular') or {}).get('end') or 0
            # lleva la hora del último negocio o, si este fue tras el cierre, la del cierre de la sesión
            is_shot = abs(t - (m.get('regularMarketTime') or 0)) <= 2 or (end and (t - end) % DAY == 0)
            if is_shot and not pv and po == ph == pl == pc:
                last = rows[-2]
                if t <= last[0] + step:
                    rows.pop()
                    last[2], last[3], last[4] = max(last[2], pc), min(last[3], pc), pc
                else:
                    rows[-1][0] = t - t % step
    else:
        # Una vela por fecha (o por semana) de la bolsa, con tiempo = medianoche UTC de esa fecha.
        off = m.get('gmtoffset') or 0
        merged = OrderedDict()
        for t, ro, rh, rl, rc, rv in rows:
            d = datetime.fromtimestamp(t + off, timezone.utc).date()
            if step > DAY:
                d -= timedelta(days=d.weekday())
            key = calendar.timegm(d.timetuple())
            cur = merged.get(key)
            if cur is None:
                merged[key] = [key, ro, rh, rl, rc, rv]
            else:
                cur[2], cur[3], cur[4], cur[5] = max(cur[2], rh), min(cur[3], rl), rc, max(cur[5], rv)
        rows = list(merged.values())

    rows.sort(key=lambda r: r[0])
    period = ((m.get('currentTradingPeriod') or {}).get('regular') or {})
    meta = {
        'name': m.get('shortName') or m.get('longName') or m.get('symbol') or '',
        'exchange': m.get('fullExchangeName') or m.get('exchangeName') or '',
        'currency': m.get('currency') or '',
        'hint': min(8, max(2, int(m.get('priceHint') or 2))),
        'at': int(m.get('regularMarketTime') or 0),
        'start': int(period.get('start') or 0), 'end': int(period.get('end') or 0),
        'globex': m.get('instrumentType') == 'FUTURE' and m.get('exchangeName') in GLOBEX,
        'off': int(m.get('gmtoffset') or 0),
    }
    return rows, meta


# ---------- Series en memoria ----------
class Series:
    """Velas de un símbolo e intervalo, en columnas compactas."""

    def __init__(self):
        self.lock = threading.Lock()
        self.t = array('q')
        self.cols = [array('d') for _ in range(5)]  # o, h, l, c, v
        self.meta = None
        self.full_at = 0.0
        self.tail_at = 0.0

    def set_rows(self, rows):
        self.t = array('q', (r[0] for r in rows))
        self.cols = [array('d', (r[k] for r in rows)) for k in range(1, 6)]

    def merge_tail(self, rows):
        """Sustituye desde la primera vela de `rows`. False si no empata con lo que hay (hueco)."""
        if not rows:
            return True
        if not len(self.t) or rows[0][0] > self.t[-1]:
            return False
        i = _bisect(self.t, rows[0][0])
        del self.t[i:]
        for col in self.cols:
            del col[i:]
        for r in rows:
            self.t.append(r[0])
            for k in range(5):
                self.cols[k].append(r[k + 1])
        return True

    def is_open(self, now):
        m = self.meta or {}
        if m.get('globex'):
            return globex_open(now, m['off'])
        return m.get('start', 0) <= now < m.get('end', 0)


def _bisect(arr, x):  # primer índice con arr[i] >= x
    lo, hi = 0, len(arr)
    while lo < hi:
        mid = (lo + hi) // 2
        if arr[mid] < x:
            lo = mid + 1
        else:
            hi = mid
    return lo


class Store:
    def __init__(self, fetch=fetch_chart, clock=time.time):
        self.fetch, self.clock = fetch, clock
        self.series = OrderedDict()
        self.misses = {}  # símbolo, o (símbolo, intervalo) si solo falta ese → hasta cuándo no se pregunta
        self.downs = {}   # (símbolo, intervalo) → (fallos seguidos de Yahoo, hasta cuándo no se insiste)
        self.lock = threading.Lock()

    def get(self, symbol, interval):
        """La serie al día. Lanza NotFound o Upstream."""
        key = (symbol, interval)
        now = self.clock()
        with self.lock:
            if max(self.misses.get(symbol, 0), self.misses.get(key, 0)) > now:
                raise NotFound(symbol)
            s = self.series.get(key)
            if s is None:
                s = self.series[key] = Series()
                while len(self.series) > MAX_SERIES:
                    self.series.popitem(last=False)
            self.series.move_to_end(key)
        yiv, _, full_q, tail_q = INTERVALS[interval]
        with s.lock:  # una sola consulta a Yahoo por serie a la vez; las demás esperan y reutilizan
            now = self.clock()
            fails, until = self.downs.get(key, (0, 0))
            if now < until:  # acaba de fallar: se sirve lo que hay, sin insistirle a Yahoo
                if s.full_at:
                    return s
                self._drop(key, s)
                raise Upstream('reintento en %d s' % (until - now + 1))
            try:
                if not s.full_at or now - s.full_at > FULL_TTL:
                    self._full(s, symbol, interval, yiv, full_q, now)
                elif now - s.tail_at > (LIVE_TTL if s.is_open(now) else IDLE_TTL):
                    rows, meta = parse_chart(self.fetch(symbol, yiv, tail_q, now), interval)
                    if s.merge_tail(rows):
                        s.meta, s.tail_at = meta, now
                    else:
                        self._full(s, symbol, interval, yiv, full_q, now)
                self.downs.pop(key, None)
            except NotFound as e:
                if s.full_at:  # ya dio velas: un «no existe» de paso no borra lo bueno
                    self._down(key, 0, self.clock() + IDLE_TTL)
                    return s
                self._drop(key, s)
                with self.lock:
                    if len(self.misses) > 2000:
                        self.misses.clear()
                    # con velas suyas de otro intervalo, el símbolo existe: lo que falta es este
                    known = isinstance(e, Empty) or any(k[0] == symbol and x.full_at for k, x in self.series.items())
                    self.misses[key if known else symbol] = now + MISS_TTL
                raise
            except Upstream:
                self._down(key, fails + 1, self.clock() + min(RETRY_MAX, 2 ** min(fails + 1, 9)))  # desde ahora: la consulta pudo tardar
                if not s.full_at:  # nada que servir
                    self._drop(key, s)
                    raise
            return s

    def _drop(self, key, s):  # una serie sin velas no ocupa el lugar de una que sí las tiene
        with self.lock:
            if self.series.get(key) is s:
                del self.series[key]

    def _down(self, key, fails, until):
        with self.lock:
            if len(self.downs) > 2000:
                self.downs.clear()
            self.downs[key] = (fails, until)

    def _full(self, s, symbol, interval, yiv, query, now):
        rows, meta = parse_chart(self.fetch(symbol, yiv, query, now), interval)
        if not rows:
            raise Empty(symbol)
        s.set_rows(rows)
        s.meta, s.full_at, s.tail_at = meta, now, now


def klines(s, limit, start_ms=None, end_ms=None, now=None):
    """Recorte al estilo Binance: desde startTime, o las últimas `limit` hasta endTime."""
    now = now or time.time()
    t = s.t
    lo, hi = 0, len(t)
    if end_ms is not None:
        hi = _bisect(t, end_ms // 1000 + 1)
    if start_ms is not None:
        lo = _bisect(t, -(-start_ms // 1000))
        hi = min(hi, lo + limit)
    else:
        lo = max(lo, hi - limit)
    m = s.meta
    fmt = '%%.%df' % m['hint']
    o, h, l, c, v = s.cols
    rows = [[t[i] * 1000, fmt % o[i], fmt % h[i], fmt % l[i], fmt % c[i], '%d' % v[i]] for i in range(lo, max(lo, hi))]
    meta = {'name': m['name'], 'exchange': m['exchange'], 'currency': m['currency'],
            'open': s.is_open(now), 'at': m['at'] * 1000}
    return {'rows': rows, 'meta': meta}


# ---------- HTTP ----------
STORE = Store()
SEARCHES = Searches()


def _int(qs, name, lo, hi, default=None):
    raw = qs.get(name, [None])[0]
    if raw is None or raw == '':
        return default
    n = int(raw)  # ValueError → 400
    if not lo <= n <= hi:
        raise ValueError(name)
    return n


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'velas'
    sys_version = ''
    timeout = 30  # una conexión muda no retiene su hilo

    def _send(self, code, body, cache='no-store'):
        data = json.dumps(body, separators=(',', ':')).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Access-Control-Allow-Origin', '*')  # la versión de escritorio corre desde file://
        self.send_header('Cache-Control', cache)
        try:
            self.end_headers()
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):  # quien preguntó ya se fue (siguió tecleando)
            self.close_connection = True

    def _search(self, qs):
        try:
            rows = SEARCHES.get(qs.get('q', [''])[0])
        except ValueError:
            return self._send(400, {'code': -1100, 'msg': 'Illegal parameters.'})
        except Upstream as e:
            print('yahoo: búsqueda %s' % e, file=sys.stderr, flush=True)
            return self._send(502, {'code': 502, 'msg': 'Upstream error.'})
        self._send(200, {'rows': rows}, 'public, max-age=3600')  # el navegador tampoco repite la consulta

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        if url.path == '/health':
            return self._send(200, {'ok': True, 'series': len(STORE.series)})
        qs = urllib.parse.parse_qs(url.query)
        if url.path == '/search':
            return self._search(qs)
        if url.path != '/klines':
            return self._send(404, {'code': 404, 'msg': 'Not found.'})
        try:
            symbol = resolve(qs.get('symbol', [''])[0])
            interval = qs.get('interval', [''])[0]
            if not symbol or interval not in INTERVALS:
                raise ValueError('symbol/interval')
            limit = _int(qs, 'limit', 1, MAX_LIMIT, 500)
            start = _int(qs, 'startTime', 0, 10 ** 14)
            end = _int(qs, 'endTime', 0, 10 ** 14)
        except ValueError:
            return self._send(400, {'code': -1100, 'msg': 'Illegal parameters.'})
        try:
            s = STORE.get(symbol, interval)
            with s.lock:
                body = klines(s, limit, start, end)
        except NotFound:
            return self._send(400, {'code': -1121, 'msg': 'Invalid symbol.'})
        except Upstream as e:
            print('yahoo: %s %s %s' % (symbol, interval, e), file=sys.stderr, flush=True)
            return self._send(502, {'code': 502, 'msg': 'Upstream error.'})
        self._send(200, body)

    def log_message(self, *args):  # sin registro por petición (nginx ya lleva el suyo)
        pass


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--host', default='127.0.0.1')
    ap.add_argument('--port', type=int, default=8099)
    a = ap.parse_args()
    srv = ThreadingHTTPServer((a.host, a.port), Handler)
    srv.daemon_threads = True
    print('velas-api en http://%s:%d' % (a.host, a.port), file=sys.stderr, flush=True)
    srv.serve_forever()


if __name__ == '__main__':
    main()
