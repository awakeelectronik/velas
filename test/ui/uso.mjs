// El conteo de uso: un aviso por aparato y por día (el de Colombia), «nueva» la primera vez y «vuelve» con la semana
// después, sin nada que identifique al aparato. velas.micapi.com apunta a un servidor HTTPS local que anota los avisos.
//   node test/ui/uso.mjs
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, ok, done, J, TMP } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NUEVA = 'https://velas.micapi.com/app/';
const dir = fs.mkdtempSync(path.join(TMP, 'uso-'));
const sitio = path.join(dir, 'sitio'), REG = path.join(dir, 'avisos'), FALLA = path.join(dir, 'falla');
fs.mkdirSync(sitio); fs.writeFileSync(REG, '');
for (const f of fs.readdirSync(ROOT)) if (!f.startsWith('.')) fs.symlinkSync(path.join(ROOT, f), path.join(sitio, f));
fs.symlinkSync(ROOT, path.join(sitio, 'app'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=velas',
  '-addext', 'subjectAltName=DNS:velas.micapi.com,DNS:velas.andino.trade', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' });
const server = spawn('python3', ['-c', `import http.server as h, os, ssl
class H(h.SimpleHTTPRequestHandler):
    def do_GET(self):
        if '/api/uso' in self.path:
            mal = os.path.exists('${FALLA}')
            if not mal: open('${REG}', 'a').write(self.path + '\\n')
            self.send_response(503 if mal else 204); self.end_headers(); return
        super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
s = h.ThreadingHTTPServer(('127.0.0.1', 8772), H)
c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain('${path.join(dir, 'c.pem')}', '${path.join(dir, 'k.pem')}')
s.socket = c.wrap_socket(s.socket, server_side=True)
s.serve_forever()`], { cwd: sitio, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const ARGS = ['--host-resolver-rules=MAP velas.micapi.com 127.0.0.1:8772, MAP velas.andino.trade 127.0.0.1:8772', '--ignore-certificate-errors'];
const avisos = () => { const t = fs.readFileSync(REG, 'utf8').trim(); fs.writeFileSync(REG, ''); return t ? t.split('\n').map((x) => x.replace('/app/api/uso?', '')) : []; };
// El reloj de la página, puesto en una fecha (UTC) y andando desde ahí.
const reloj = (iso) => `(() => { const D = Date, t0 = D.now(), base = D.parse(${J(iso)}); const now = () => base + (D.now() - t0);
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } }; })();`;
let port = 9620;
const visita = async (iso, { profile, url = NUEVA, espera = 2500, antes = '', luego = null }) => {
  const b = await launch(url, { port: port++, args: ARGS, profile, preload: reloj(iso) + antes });
  await b.sleep(espera);
  const r = luego ? await luego(b) : null;
  // Un cierre normal y no close(), que mata el proceso y pierde lo último que guardó localStorage.
  b.send('Browser.close');
  for (let i = 0; i < 40; i++) { await b.sleep(250); try { await fetch(`http://127.0.0.1:${port - 1}/json/version`); } catch { break; } }
  await b.sleep(300);
  return r;
};

try {
  let p = path.join(dir, 'prof-web');
  await visita('2027-01-04T15:00:00Z', { profile: p, luego: async (b) => { await b.eval('location.reload()'); await b.sleep(2500); } });
  let a = avisos();
  ok('la primera vez: un solo aviso, «nueva», aunque se recargue', J(a) === J(['v=nueva']), J(a));
  await visita('2027-01-05T04:30:00Z', { profile: p }); // en UTC ya es 5; en Colombia todavía es 4
  a = avisos();
  ok('el mismo día de Colombia no avisa otra vez', a.length === 0, J(a));
  await visita('2027-01-05T05:30:00Z', { profile: p });
  a = avisos();
  ok('al día siguiente: vuelve, semana 1', J(a) === J(['v=vuelve&semana=1']), J(a));
  await visita('2027-01-18T15:00:00Z', { profile: p });
  a = avisos();
  ok('a las dos semanas justas: semana 3', J(a) === J(['v=vuelve&semana=3']), J(a));
  await visita('2029-01-18T15:00:00Z', { profile: p });
  a = avisos();
  ok('a los dos años: semana 52, sin más detalle', J(a) === J(['v=vuelve&semana=52']), J(a));

  p = path.join(dir, 'prof-falla');
  fs.writeFileSync(FALLA, '');
  const u = await visita('2027-01-04T15:00:00Z', { profile: p, luego: async (b) => b.eval(`localStorage.getItem('velas.uso')`) });
  fs.rmSync(FALLA);
  await visita('2027-01-06T15:00:00Z', { profile: p });
  a = avisos();
  ok('si el aviso no llegó, sigue siendo «nueva» cuando llegue', J(a) === J(['v=nueva']) && JSON.parse(u).u === '', J({ a, u }));

  p = path.join(dir, 'prof-antes');
  await visita('2027-01-04T15:00:00Z', { profile: p, antes: `if (!localStorage.getItem('velas.cfg.v1')) localStorage.setItem('velas.cfg.v1', '{}');` });
  a = avisos();
  ok('quien ya usaba Velas antes del conteo no sale como nuevo', J(a) === J(['v=vuelve']), J(a));

  p = path.join(dir, 'prof-tienda');
  await visita('2027-01-04T15:00:00Z', { profile: p, url: NUEVA + '?tienda=play', espera: 4500 });
  a = avisos();
  ok('app de tienda recién instalada: pasa por la mudanza y avisa una vez, «nueva»', J(a) === J(['v=nueva']), J(a));

  p = path.join(dir, 'prof-abierta');
  await visita('2027-01-05T04:59:55Z', { profile: p, luego: async (b) => { await b.sleep(4000); await b.eval(`document.dispatchEvent(new Event('visibilitychange'))`); await b.sleep(500); } });
  a = avisos();
  ok('abierta al pasar la medianoche: cuenta los dos días', J(a) === J(['v=nueva', 'v=vuelve&semana=1']), J(a));

  p = path.join(dir, 'prof-yo');
  await visita('2027-01-04T15:00:00Z', { profile: p, url: NUEVA + '?yo=1' });
  a = avisos();
  ok('el aparato del dueño avisa con su marca', J(a) === J(['v=nueva&yo=1']), J(a));

  await visita('2027-01-04T15:00:00Z', { profile: path.join(dir, 'prof-vieja'), url: 'https://velas.andino.trade/' });
  a = avisos();
  ok('fuera del sitio publicado no avisa', a.length === 0, J(a));
} finally {
  server.kill();
  fs.rmSync(dir, { recursive: true, force: true });
}
done();
