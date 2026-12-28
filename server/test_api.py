"""Pruebas del traductor Yahoo → velas. Correr: python3 -m unittest discover -s server"""
import unittest

import velas_api as api

T0 = 1795617000  # 2026-11-25 14:30 UTC = 9:30 en Nueva York (gmtoffset -18000)
META = {'shortName': 'Apple Inc.', 'fullExchangeName': 'NasdaqGS', 'currency': 'USD', 'priceHint': 2, 'gmtoffset': -18000,
        'regularMarketTime': 0, 'currentTradingPeriod': {'regular': {'start': T0, 'end': T0 + 23400}}}


def chart(ts, bars, **meta):
    cols = list(zip(*bars)) if bars else [[], [], [], [], []]
    return {'meta': dict(META, **meta), 'timestamp': ts,
            'indicators': {'quote': [dict(zip(('open', 'high', 'low', 'close', 'volume'), map(list, cols)))]}}


class Parse(unittest.TestCase):
    def test_velas_nulas_se_saltan(self):
        rows, _ = api.parse_chart(chart([T0, T0 + 60, T0 + 120], [(1, 2, 0.5, 1.5, 10), (None,) * 5, (1.5, 3, 1, 2, 20)]), '1m')
        self.assertEqual([r[0] for r in rows], [T0, T0 + 120])

    def test_foto_dentro_de_la_vela_es_su_cierre(self):
        rows, _ = api.parse_chart(chart([T0, T0 + 60, T0 + 97], [(1, 2, 1, 1.5, 10), (1.5, 1.6, 1.4, 1.5, 5), (1.7, 1.7, 1.7, 1.7, 0)],
                                        regularMarketTime=T0 + 97), '1m')
        self.assertEqual(rows[-1], [T0 + 60, 1.5, 1.7, 1.4, 1.7, 5])
        self.assertEqual(len(rows), 2)

    def test_foto_del_cierre_de_sesion_no_crea_vela(self):  # 20:59 y luego la foto a las 21:00:00
        end = T0 + 23400
        rows, _ = api.parse_chart(chart([end - 120, end - 60, end], [(1, 1, 1, 1, 9), (1, 2, 1, 1.5, 9), (1.4, 1.4, 1.4, 1.4, 0)],
                                        regularMarketTime=end + 2), '1m')
        self.assertEqual([r[0] for r in rows], [end - 120, end - 60])
        self.assertEqual(rows[-1][4], 1.4)

    def test_foto_del_cierre_con_ultimo_negocio_tardio(self):  # subasta de cierre: el negocio es 3 s después
        end = T0 + 23400
        for reg in (end + 3, end + 240):
            rows, _ = api.parse_chart(chart([end - 9000, end], [(1, 2, 1, 1.5, 9), (1.4, 1.4, 1.4, 1.4, 0)], regularMarketTime=reg), '4h')
            self.assertEqual([(r[0], r[4]) for r in rows], [(end - 9000, 1.4)])
        # al día siguiente Yahoo ya describe la sesión nueva: la foto de ayer sigue siendo foto
        rows, _ = api.parse_chart(chart([end - 60, end], [(1, 2, 1, 1.5, 9), (1.4, 1.4, 1.4, 1.4, 0)], regularMarketTime=end + 3,
                                        currentTradingPeriod={'regular': {'start': T0 + 86400, 'end': end + 86400}}), '1m')
        self.assertEqual(len(rows), 1)

    def test_foto_mas_alla_de_velas_atrasadas_es_la_vela_en_curso(self):
        rows, _ = api.parse_chart(chart([T0, T0 + 60, T0 + 4000 + 40], [(1, 1, 1, 1, 9), (1, 2, 1, 1.5, 9), (3, 3, 3, 3, 0)],
                                        regularMarketTime=T0 + 4040), '1m')
        self.assertEqual([r[0] for r in rows], [T0, T0 + 60, T0 + 4020])
        self.assertEqual(rows[1][4], 1.5)

    def test_vela_plana_que_no_es_la_foto_se_conserva(self):
        rows, _ = api.parse_chart(chart([T0, T0 + 3600], [(1, 1, 1, 1, 0), (1, 1, 1, 1, 0)], regularMarketTime=T0 + 5000), '1h')
        self.assertEqual(len(rows), 2)

    def test_diario_usa_la_fecha_de_la_bolsa(self):
        # la vela de hoy llega con la hora del último negocio, no con la de apertura
        rows, _ = api.parse_chart(chart([T0 - 86400, T0 + 5000], [(1, 2, 1, 1.5, 100), (1.5, 3, 1.4, 2.5, 50)]), '1d')
        self.assertEqual([r[0] for r in rows], [1795478400, 1795564800])  # 24 y 25 de nov, 00:00 UTC

    def test_semanal_funde_la_foto_en_su_semana(self):
        lunes = 1795410000  # 2026-11-23 05:00 UTC = lunes 00:00 en Nueva York
        rows, _ = api.parse_chart(chart([lunes - 7 * 86400, lunes, T0 + 23402],
                                        [(5, 6, 4, 5, 900), (5, 7, 4.5, 6, 800), (6.5, 7.5, 6, 6.8, 300)]), '1w')
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[-1], [1795392000, 5, 7.5, 4.5, 6.8, 800])  # lunes 23, 00:00 UTC

    def test_meta(self):
        _, m = api.parse_chart(chart([T0], [(1, 1, 1, 1, 1)], priceHint=4), '1h')
        self.assertEqual((m['name'], m['exchange'], m['hint'], m['start']), ('Apple Inc.', 'NasdaqGS', 4, T0))


class Globex(unittest.TestCase):
    SUN = 1795993200  # domingo 2026-11-29 18:00 en Nueva York (23:00 UTC)

    def test_horario(self):
        ny, h = -18000, 3600
        sun = self.SUN
        casos = [(sun - 60, False), (sun, True),                    # el domingo abre a las 18:00
                 (sun + 2 * 86400 + 23 * h - 60, True),              # martes 16:59
                 (sun + 2 * 86400 + 23 * h, False),                  # martes 17:00: pausa
                 (sun + 3 * 86400, True),                            # martes 18:00
                 (sun + 5 * 86400 - h - 60, True), (sun + 5 * 86400 - h, False),  # viernes 16:59 / 17:00
                 (sun + 6 * 86400, False), (sun + 7 * 86400 - 60, False)]     # sábado, domingo 17:59
        for i, (t, want) in enumerate(casos):
            self.assertEqual(api.globex_open(t, ny), want, i)

    def test_serie_de_futuros_usa_globex(self):
        sun = self.SUN
        _, m = api.parse_chart(chart([T0], [(1, 1, 1, 1, 1)], instrumentType='FUTURE', exchangeName='CME',
                                     currentTradingPeriod={'regular': {'start': sun - 18 * 3600, 'end': sun + 6 * 3600}}), '1h')
        s = api.Series()
        s.meta = m
        self.assertFalse(s.is_open(sun - 3600))  # domingo 17:00: para Yahoo ya es sesión, no lo es
        self.assertTrue(s.is_open(sun + 60))
        s.meta = dict(m, globex=False)          # acciones: la sesión de Yahoo
        self.assertTrue(s.is_open(sun - 3600))


class Resolve(unittest.TestCase):
    def test_alias_y_validacion(self):
        self.assertEqual(api.resolve('spx500usd'), 'ES=F')
        self.assertEqual(api.resolve('spx'), 'ES=F')
        self.assertEqual(api.resolve('gspc'), '^GSPC')
        self.assertEqual(api.resolve(' usoil '), 'CL=F')
        self.assertEqual(api.resolve('lmnd'), 'LMND')
        self.assertEqual(api.resolve('ECOPETROL.CL'), 'ECOPETROL.CL')
        for bad in ('', 'a/b', '../x', 'AAPL?x=1', 'A' * 30, 'http://x', '.env'):
            self.assertIsNone(api.resolve(bad), bad)


class FakeYahoo:
    """Yahoo de mentira: velas de 1 minuto desde T0 hasta `self.now`."""

    def __init__(self):
        self.now, self.calls, self.fail = T0 + 600, [], None

    def __call__(self, symbol, yiv, query, now=None):
        self.calls.append(query)
        if self.fail:
            raise self.fail
        if symbol == 'NOPE':
            raise api.NotFound(symbol)
        if symbol == 'FONDO' and yiv == '1m':  # un fondo: tiene velas de un día y no de un minuto
            return chart([], [])
        n = int((self.now - T0) // 60) + 1
        first = max(0, n - 5) if query == 'range=1d' else 0
        ts = [T0 + 60 * i for i in range(first, n)]
        bars = [(10 + i, 11 + i, 9 + i, 10.5 + i + (self.now % 60) / 100, 100) for i in range(first, n)]
        return chart(ts, bars, regularMarketTime=int(self.now))


class Cache(unittest.TestCase):
    def setUp(self):
        self.y = FakeYahoo()
        self.store = api.Store(fetch=self.y, clock=lambda: self.y.now)

    def test_historia_una_vez_y_luego_solo_la_cola(self):
        s = self.store.get('AAPL', '1m')
        self.assertEqual(len(s.t), 11)
        self.store.get('AAPL', '1m')                 # dentro de los 3 s: ni una consulta más
        self.assertEqual(self.y.calls, ['range=7d'])
        self.y.now += 65
        s = self.store.get('AAPL', '1m')
        self.assertEqual(self.y.calls, ['range=7d', 'range=1d'])
        self.assertEqual(len(s.t), 12)
        self.assertEqual(list(s.t), [T0 + 60 * i for i in range(12)])

    def test_mercado_cerrado_refresca_cada_minuto(self):
        self.y.now = T0 + 23400 + 100
        self.store.get('AAPL', '1m')
        self.y.now += 30
        self.store.get('AAPL', '1m')
        self.assertEqual(len(self.y.calls), 1)
        self.y.now += 40
        self.store.get('AAPL', '1m')
        self.assertEqual(len(self.y.calls), 2)

    def test_hueco_vuelve_a_pedir_la_historia(self):
        self.store.get('AAPL', '1m')
        self.y.now += 3600                           # la cola (5 velas) ya no empata con lo guardado
        s = self.store.get('AAPL', '1m')
        self.assertEqual(self.y.calls, ['range=7d', 'range=1d', 'range=7d'])
        self.assertEqual(len(s.t), 71)

    def test_simbolo_inexistente_se_recuerda(self):
        for _ in range(3):
            with self.assertRaises(api.NotFound):
                self.store.get('NOPE', '1d')
        self.assertEqual(len(self.y.calls), 1)

    def test_si_yahoo_falla_sirve_lo_que_tiene(self):
        self.store.get('AAPL', '1m')
        self.y.now += 10
        self.y.fail = api.Upstream('HTTP 500')
        s = self.store.get('AAPL', '1m')
        self.assertEqual(len(s.t), 11)
        self.y.fail = None
        with self.assertRaises(api.Upstream):        # sin nada guardado no hay qué servir
            self.y.fail = api.Upstream('HTTP 500')
            self.store.get('MSFT', '1m')

    def test_sin_velas_en_un_intervalo_no_esconde_los_demas(self):
        for _ in range(3):
            with self.assertRaises(api.NotFound):
                self.store.get('FONDO', '1m')
        self.assertEqual(len(self.y.calls), 1)       # se recuerda: no se vuelve a preguntar…
        self.assertTrue(len(self.store.get('FONDO', '1d').t))  # …pero en 1 día sí abre

    def test_un_no_existe_de_paso_no_borra_la_serie(self):
        self.store.get('AAPL', '1m')
        self.y.now += 10
        self.y.fail = api.NotFound('AAPL')
        self.assertEqual(len(self.store.get('AAPL', '1m').t), 11)
        self.y.fail = None
        self.y.now += 65                             # y al rato se pone al día
        self.assertEqual(len(self.store.get('AAPL', '1m').t), 12)
        self.assertTrue(len(self.store.get('AAPL', '1d').t))

    def test_un_no_existe_en_un_intervalo_no_esconde_los_que_ya_dieron(self):
        self.store.get('AAPL', '1d')
        self.y.fail = api.NotFound('AAPL')
        with self.assertRaises(api.NotFound):
            self.store.get('AAPL', '1m')
        self.y.fail = None
        self.assertTrue(len(self.store.get('AAPL', '1d').t))

    def test_la_espera_cuenta_desde_que_yahoo_fallo(self):
        real = self.y.__call__

        def tarda(*a, **k):                          # 24 s para no contestar
            self.y.now += 24
            return real(*a, **k)

        self.store.fetch = tarda
        self.y.fail = api.Upstream('timeout')
        for _ in range(2):                           # el segundo pedido no vuelve a esperar
            with self.assertRaises(api.Upstream):
                self.store.get('AAPL', '1m')
        self.assertEqual(len(self.y.calls), 1)

    def test_con_yahoo_caido_no_se_insiste_en_cada_pedido(self):
        self.store.get('AAPL', '1m')
        self.y.now += api.FULL_TTL + 60              # la historia ya venció: toca pedirla entera
        self.y.fail = api.Upstream('HTTP 500')
        antes = len(self.y.calls)
        for _ in range(60):                          # 60 pedidos en 30 s
            self.assertTrue(self.store.get('AAPL', '1m').full_at)
            with self.assertRaises(api.Upstream):
                self.store.get('MSFT', '1m')         # y otro símbolo, sin nada guardado
            self.y.now += 0.5
        self.assertLessEqual(len(self.y.calls) - antes, 10)
        self.assertNotIn(('MSFT', '1m'), self.store.series)
        self.y.fail = None
        self.y.now += api.RETRY_MAX                  # vuelve Yahoo: se pone al día y olvida los fallos
        self.assertTrue(len(self.store.get('MSFT', '1m').t))
        self.store.get('AAPL', '1m')
        self.assertEqual(self.store.downs, {})

    def test_si_yahoo_limita_se_le_da_un_respiro(self):
        import io
        import urllib.error
        real, reloj, hechas = api.urllib.request.urlopen, [1000.0], []

        def limita(req, timeout=0):
            hechas.append(req.full_url)
            raise urllib.error.HTTPError(req.full_url, codigo[0], 'x', {}, io.BytesIO())

        codigo, tiempo = [429], api.time
        api.urllib.request.urlopen = limita
        api.time = type('T', (), {'time': staticmethod(lambda: reloj[0]), 'sleep': staticmethod(lambda s: None)})
        try:
            for esperado in (30, 60, 120, 240, 300, 300):
                n = len(hechas)
                for _ in range(5):                   # la primera prueba los dos servidores; las demás ni salen
                    with self.assertRaises(api.Upstream):
                        api.yahoo('/x', lambda j: j)
                self.assertEqual(len(hechas) - n, 2)
                self.assertEqual(api._pause[0] - reloj[0], esperado)
                reloj[0] += esperado
            import threading                         # los que ya hacían fila tampoco salen
            n = len(hechas)
            for _ in range(4):
                api._gate.acquire()
            hilos = [threading.Thread(target=lambda: self.assertRaises(api.Upstream, api.yahoo, '/x', lambda j: j)) for _ in range(12)]
            for h in hilos:
                h.start()
            for _ in range(4):
                api._gate.release()
            for h in hilos:
                h.join()
            self.assertLessEqual(len(hechas) - n, 8)  # a lo sumo los cuatro que caben a la vez, a dos servidores
            reloj[0] += 600
            codigo[0] = 500                          # otra falla no pausa
            for _ in range(2):
                n = len(hechas)
                with self.assertRaises(api.Upstream):
                    api.yahoo('/x', lambda j: j)
                self.assertEqual(len(hechas) - n, 2)
        finally:
            api.urllib.request.urlopen, api.time = real, tiempo
            api._pause[:] = [0.0, 0]
            api._last_call[0] = 0.0

    def test_recorte_como_binance(self):
        s = self.store.get('AAPL', '1m')
        k = lambda **kw: [r[0] // 1000 - T0 for r in api.klines(s, now=self.y.now, **kw)['rows']]
        self.assertEqual(k(limit=3), [480, 540, 600])
        self.assertEqual(k(limit=3, end_ms=(T0 + 300) * 1000 - 1), [120, 180, 240])
        self.assertEqual(k(limit=1000, start_ms=(T0 + 540) * 1000), [540, 600])
        self.assertEqual(k(limit=2, start_ms=(T0 + 60) * 1000), [60, 120])
        out = api.klines(s, 1, now=self.y.now)
        self.assertEqual(out['rows'][0][1:], ['20.00', '21.00', '19.00', '20.50', '100'])
        self.assertEqual(out['meta'], {'name': 'Apple Inc.', 'exchange': 'NasdaqGS', 'currency': 'USD', 'open': True, 'at': (T0 + 600) * 1000})


QUOTES = [
    {'symbol': 'AAPL', 'shortname': 'Apple Inc.', 'longname': 'Apple  Inc.', 'exchDisp': 'NASDAQ', 'quoteType': 'EQUITY'},
    {'symbol': 'BTC-USD', 'shortname': 'Bitcoin USD', 'exchDisp': 'CCC', 'quoteType': 'CRYPTOCURRENCY'},
    {'symbol': 'ES=F', 'shortname': 'E-Mini S&P 500 Dec 26', 'longname': None, 'exchDisp': 'Chicago Mercantile Exchange', 'quoteType': 'FUTURE'},
    {'symbol': 'RKLB281215C00145000', 'shortname': 'RKLB Dec 2028 145.000 call', 'exchDisp': 'OPR', 'quoteType': 'OPTION'},
    {'symbol': 'A/B', 'shortname': 'símbolo que la app no sabría pedir', 'quoteType': 'EQUITY'},
    {'shortname': 'sin símbolo', 'quoteType': 'EQUITY'},
]


class Search(unittest.TestCase):
    def setUp(self):
        self.now, self.calls, self.fail = 1000.0, [], None

        def fetch(q):
            self.calls.append(q)
            if self.fail:
                raise self.fail
            return QUOTES

        self.s = api.Searches(fetch=fetch, clock=lambda: self.now)

    def test_solo_lo_que_la_app_puede_abrir(self):
        self.assertEqual(api.parse_search(QUOTES), [
            ['AAPL', 'Apple Inc.', 'NASDAQ', 'EQUITY'],
            ['BTC-USD', 'Bitcoin USD', 'CCC', 'CRYPTOCURRENCY'],
            ['SPX', 'E-Mini S&P 500 Dec 26', 'Chicago Mercantile Exchange', 'FUTURE'],  # con el nombre que usa la app
        ])
        for sym, alias in (('GC=F', 'GOLD'), ('^GSPC', 'GSPC'), ('COP=X', 'USDCOP'), ('BRK-B', 'BRKB'), ('^TNX', 'US10Y')):
            self.assertEqual(api.parse_search([{'symbol': sym, 'quoteType': 'INDEX'}])[0][0], alias)
            self.assertEqual(api.resolve(alias), sym)  # y ese nombre vuelve al mismo símbolo
        self.assertEqual(api.parse_search(None), [])

    def test_lo_que_se_llama_como_un_alias_no_se_ofrece(self):
        # la acción ES (Eversource) se pediría como ES, que es el futuro del S&P; WTI (W&T Offshore), el petróleo
        q = [{'symbol': 'ES', 'longname': 'Eversource Energy', 'exchDisp': 'NYSE', 'quoteType': 'EQUITY'},
             {'symbol': 'WTI', 'longname': 'W&T Offshore, Inc.', 'exchDisp': 'NYSE', 'quoteType': 'EQUITY'},
             {'symbol': 'ESS', 'longname': 'Essex Property Trust', 'exchDisp': 'NYSE', 'quoteType': 'EQUITY'}]
        self.assertEqual([r[0] for r in api.parse_search(q)], ['ESS'])
        for row in api.parse_search(QUOTES + q):  # todo lo que se ofrece se abre como lo que dice ser
            self.assertIn(api.resolve(row[0]), (row[0], api.ALIASES.get(row[0])))

    def test_respuesta_rara_no_rompe(self):
        raros = [None, 'x', 7, {'symbol': 5, 'quoteType': 'EQUITY'}, {'symbol': 'OK', 'quoteType': 'EQUITY', 'longname': 9, 'shortname': ['a'], 'exchDisp': 3.5}]
        self.assertEqual(api.parse_search(raros), [['OK', '', '', 'EQUITY']])
        self.assertEqual(api.parse_search({'quotes': 1}), [])

    def test_las_busquedas_van_de_a_dos_y_la_tercera_espera_su_turno(self):
        import threading
        real, wait = api.yahoo, api.SEARCH_WAIT
        api.yahoo = lambda path, pick: ['ok']
        self.assertTrue(api._search_gate.acquire(blocking=False))
        self.assertTrue(api._search_gate.acquire(blocking=False))
        try:
            api.SEARCH_WAIT = 0.05
            with self.assertRaises(api.Upstream):   # el turno no llega a tiempo: se rinde sin llamar a Yahoo
                api.fetch_search('appl')
            api.SEARCH_WAIT = 5
            threading.Timer(0.05, api._search_gate.release).start()
            self.assertEqual(api.fetch_search('appl'), ['ok'])  # se libera un turno: la que esperaba pasa
            self.assertTrue(api._search_gate.acquire(blocking=False))
        finally:
            api.yahoo, api.SEARCH_WAIT = real, wait
            api._search_gate.release()
            api._search_gate.release()

    def test_la_misma_consulta_no_se_repite_en_un_dia(self):
        rows = self.s.get('appl')
        self.assertEqual(rows[0][0], 'AAPL')
        self.s.get('  APPL ')                        # mayúsculas y espacios: la misma consulta
        self.assertEqual(self.calls, ['appl'])
        self.now += api.SEARCH_TTL + 1
        self.s.get('appl')
        self.assertEqual(self.calls, ['appl', 'appl'])

    def test_consulta_invalida(self):
        for bad in ('', '   ', 'x' * 41, 'a\x00b', None):
            with self.assertRaises(ValueError, msg=repr(bad)):
                self.s.get(bad)
        self.assertEqual(self.calls, [])

    def test_si_yahoo_falla_no_se_guarda(self):
        self.fail = api.Upstream('HTTP 500')
        with self.assertRaises(api.Upstream):
            self.s.get('appl')
        self.fail = None
        self.assertEqual(len(self.s.get('appl')), 3)
        self.fail = api.NotFound('x')                # consulta que Yahoo rechaza: nada, y se recuerda
        self.assertEqual(self.s.get('%%'), [])
        self.assertEqual(self.s.get('%%'), [])
        self.assertEqual(self.calls, ['appl', 'appl', '%%'])

    def test_techo_de_memoria(self):
        for i in range(api.MAX_SEARCHES + 50):
            self.s.get('q%d' % i)
        self.assertEqual(len(self.s.hits), api.MAX_SEARCHES)
        self.assertNotIn('q0', self.s.hits)


if __name__ == '__main__':
    unittest.main()
