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


if __name__ == '__main__':
    unittest.main()
